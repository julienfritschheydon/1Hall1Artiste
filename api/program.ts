// Vercel Serverless Function — proxy + parse Google Sheets CSV
// Résultat mis en cache 1h côté edge (s-maxage=3600).
// L'app fetch /api/program au lieu de Google Sheets directement.

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { isAdminRequest } from "./_admin.js";
import { rtdbGet, rtdbPut } from "./_firebase.js";
import {
  SHEETS,
  csvUrl,
  slugify,
  ensureUniqueId,
  parseYesNo,
  pick,
  fetchCsv,
  parseCsv,
  locationSet,
} from "./_sheets.js";
import { fetchArtistOverrides, applyOverrides } from "./_overrides.js";
import { loadPublicProgramFromSupabase } from "./_bo/programBridge.js";

export type ProgramPublicationMode = "off" | "building" | "live";

export interface ProgramPublicationState {
  mode: ProgramPublicationMode;
  editionYear: number;
  message?: string;
  updatedAt?: string;
}

const PROGRAM_SETTINGS_PATH = "app-settings/program";
const VALID_MODES = new Set<ProgramPublicationMode>(["off", "building", "live"]);

function defaultEditionYear(): number {
  const now = new Date();
  // Après septembre (mois > 8), on prépare déjà l'édition de l'année suivante.
  return now.getMonth() > 8 ? now.getFullYear() + 1 : now.getFullYear();
}

async function getProgramPublication(): Promise<ProgramPublicationState> {
  try {
    const raw = await rtdbGet<Partial<ProgramPublicationState>>(PROGRAM_SETTINGS_PATH);
    if (raw && typeof raw.mode === "string" && VALID_MODES.has(raw.mode as ProgramPublicationMode)) {
      return {
        mode: raw.mode as ProgramPublicationMode,
        editionYear:
          typeof raw.editionYear === "number" && raw.editionYear >= 2025 && raw.editionYear <= 2050
            ? raw.editionYear
            : defaultEditionYear(),
        message: typeof raw.message === "string" && raw.message.trim() ? raw.message.trim().slice(0, 240) : undefined,
        updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : undefined,
      };
    }
  } catch (err) {
    console.warn("[program] Lecture app-settings/program échouée, fallback mode live:", err);
  }
  return { mode: "live", editionYear: defaultEditionYear() };
}

const EXPO_HOURS = "12h00 - 19h00";

// Horaire affiché sur la fiche d'un exposant : reflète ses jours réels de présence
// (Samedi/Dimanche dans le Sheet), au lieu d'annoncer systématiquement les deux jours.
function expoTimeLabel(days: string[]): string {
  if (days.includes("samedi") && days.includes("dimanche")) return `${EXPO_HOURS}, samedi et dimanche`;
  if (days.includes("samedi")) return `${EXPO_HOURS}, samedi`;
  if (days.includes("dimanche")) return `${EXPO_HOURS}, dimanche`;
  return EXPO_HOURS;
}

// ── Parsers ───────────────────────────────────────────────────────────────────

function buildExpos(rows: Record<string, string>[], artistIds: Set<string>, eventIds: Set<string>) {
  const events: object[] = [];
  const artists: object[] = [];

  for (const row of rows) {
    const name = pick(row, "Prénom et Nom de l'artiste", "Prénom et Nom", "Nom de l'artiste");
    if (!name) continue;

    const samedi = parseYesNo(pick(row, "Samedi"));
    const dimanche = parseYesNo(pick(row, "Dimanche"));
    if (!samedi && !dimanche) continue;

    const days: string[] = [];
    if (samedi) days.push("samedi");
    if (dimanche) days.push("dimanche");

    const adresse = pick(row, "Adresse expo", "Adresse");
    const locationId = locationSet.has(adresse) ? adresse : null;
    if (!locationId) {
      console.warn(`[program] expo "${name}" — lieu introuvable: "${adresse}"`);
      continue;
    }

    const presentation = pick(row, "Deux lignes pour vous présenter", "Présentation");
    // Titre = "Titre de l'expo" si renseigné, sinon le nom de l'artiste (jamais la description).
    const title = pick(row, "Titre", "Titre de l'exposition") || name;
    const category = pick(row, "Type d'évènement", "Type d'événement", "Type d'evenement", "Type") || "Exposition";

    const artistId = ensureUniqueId(slugify(name), artistIds);
    artists.push({
      id: artistId,
      name,
      type: "exposition",
      category,
      title,
      presentation,
      email: pick(row, "Adresse e-mail", "Email") || undefined,
      instagram: pick(row, "Compte Instagram (si vous en avez un)", "Compte Instagram", "Instagram") || undefined,
      facebook: pick(row, "Compte Facebook (si vous en avez un)", "Compte Facebook", "Facebook") || undefined,
      website: pick(row, "Site internet (si vous en avez un)", "Site internet", "Website") || undefined,
    });

    const eventId = ensureUniqueId(`expo-${artistId}`, eventIds);
    events.push({
      id: eventId,
      artistId,
      title,
      time: expoTimeLabel(days),
      days,
      locationId,
      locationName: locationId,
      artistName: name,
      type: "exposition",
      category,
    });
  }

  return { events, artists };
}

function buildConcerts(rows: Record<string, string>[], artistIds: Set<string>, eventIds: Set<string>) {
  const events: object[] = [];
  const artists: object[] = [];

  for (const row of rows) {
    const name = pick(row, "Nom du groupe", "Groupe", "Nom");
    if (!name) continue;

    const samedi = parseYesNo(pick(row, "Samedi"));
    const dimanche = parseYesNo(pick(row, "Dimanche"));
    if (!samedi && !dimanche) continue;

    const days: string[] = [];
    if (samedi) days.push("samedi");
    if (dimanche) days.push("dimanche");

    const adresse = pick(row, "Adresse concert", "Adresse");
    const locationId = locationSet.has(adresse) ? adresse : "quai-turenne-9-concert";

    const photos = [
      pick(row, "Liens vers une photo", "Photo 1"),
      pick(row, "Liens vers une seconde photo", "Photo 2"),
      pick(row, "Liens vers une troisième photo", "Photo 3"),
    ].filter(Boolean);

    const category = pick(row, "Type d'évènement", "Type d'événement", "Type d'evenement", "Type") || "Concert";

    const artistId = ensureUniqueId(slugify(name), artistIds);
    artists.push({
      id: artistId,
      name,
      type: "concert",
      category,
      title: name,
      presentation: pick(row, "Présentation") || undefined,
      email: pick(row, "Email") || undefined,
      instagram: pick(row, "Compte Instagram", "Instagram") || undefined,
      facebook: pick(row, "Compte Facebook", "Facebook") || undefined,
      website: pick(row, "Site internet", "Website") || undefined,
      image: photos[0] || undefined,
      photos: photos.length > 0 ? photos : undefined,
    });

    for (const day of days) {
      const dayCapitalized = day.charAt(0).toUpperCase() + day.slice(1);
      const time = pick(row, `Horaires ${dayCapitalized}`, "Horaires", "Horaire") || "";

      const eventId = ensureUniqueId(`concert-${artistId}-${day}`, eventIds);
      events.push({
        id: eventId,
        artistId,
        title: name,
        time,
        days: [day],
        locationId,
        locationName: locationId,
        artistName: name,
        type: "concert",
        category,
        image: photos[0] || undefined,
      });
    }
  }

  return { events, artists };
}

// ── Handler ───────────────────────────────────────────────────────────────────

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // CORS pour dev local (app tourne sur localhost:8082)
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  // Mise à jour du cycle de vie de publication du programme (admin authentifié uniquement)
  if (req.method === "POST") {
    if (!isAdminRequest(req)) {
      return res.status(401).json({ error: "Authentification admin requise" });
    }
    const b = (req.body || {}) as Record<string, unknown>;
    const mode = typeof b.mode === "string" ? (b.mode as ProgramPublicationMode) : null;
    if (!mode || !VALID_MODES.has(mode)) {
      return res.status(400).json({ error: "Mode invalide (attendu : off, building ou live)" });
    }
    const rawYear = Number(b.editionYear);
    const editionYear =
      Number.isInteger(rawYear) && rawYear >= 2025 && rawYear <= 2050
        ? rawYear
        : defaultEditionYear();
    const message = typeof b.message === "string" ? b.message.trim().slice(0, 240) : "";

    const publication: ProgramPublicationState = {
      mode,
      editionYear,
      ...(message ? { message } : {}),
      updatedAt: new Date().toISOString(),
    };
    await rtdbPut(PROGRAM_SETTINGS_PATH, publication);
    return res.status(200).json({ ok: true, publication });
  }

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Méthode non autorisée" });
  }

  try {
    const publication = await getProgramPublication();
    const bypassEdgeCache = req.query?.fresh !== undefined;
    const cacheHeader = bypassEdgeCache
      ? "no-store"
      : publication.mode === "off"
        ? "s-maxage=15, stale-while-revalidate=30"
        : "s-maxage=30, stale-while-revalidate=30";

    // Mode OFF (pause après les Journées du Patrimoine) : on ne renvoie aucun artiste de l'édition passée.
    if (publication.mode === "off") {
      res.setHeader("Cache-Control", cacheHeader);
      return res.status(200).json({
        events: [],
        artists: [],
        publication,
        fetchedAt: Date.now(),
      });
    }

    // Pont Back-office 2027 (Supabase) : zéro ressaisie dès que editions.program_source = 'supabase'.
    const supabaseProgram = await loadPublicProgramFromSupabase();
    if (supabaseProgram) {
      res.setHeader("Cache-Control", cacheHeader);
      return res.status(200).json({
        events: supabaseProgram.events,
        artists: supabaseProgram.artists,
        publication,
        fetchedAt: Date.now(),
      });
    }

    const [expoCsv, concertCsv] = await Promise.all([
      fetchCsv(csvUrl(SHEETS.expositions.id, SHEETS.expositions.gid)),
      fetchCsv(csvUrl(SHEETS.concerts.id, SHEETS.concerts.gid)),
    ]);

    const artistIds = new Set<string>();
    const eventIds = new Set<string>();

    const expo = buildExpos(parseCsv(expoCsv), artistIds, eventIds);
    const concert = buildConcerts(parseCsv(concertCsv), artistIds, eventIds);

    // Fusionne les éditions artistes (Firebase) par-dessus les données Sheet.
    const overrides = await fetchArtistOverrides();
    const artists = applyOverrides([...expo.artists, ...concert.artists] as { id: string }[], overrides);

    // Propage la vignette (thumbnail prioritaire) vers les événements pour l'affichage des cartes.
    const artistById = new Map(artists.map((a: any) => [a.id, a]));
    const events = [...expo.events, ...concert.events].map((ev: any) => {
      const a = artistById.get(ev.artistId);
      const img = a?.thumbnail || ev.image || a?.image;
      return img ? { ...ev, image: img, imageUrl: img } : ev;
    });

    const program = {
      events,
      artists,
      publication,
      fetchedAt: Date.now(),
    };

    console.log(`[program] (${publication.mode}) ${program.events.length} events, ${program.artists.length} artistes`);

    // Cache court sans fenêtre stale d'1h pour que les changements de statut (off/building/live)
    // et les éditions artistes apparaissent vite ; `no-store` si `?fresh` est demandé.
    res.setHeader("Cache-Control", cacheHeader);
    return res.status(200).json(program);
  } catch (err) {
    console.error("[program] Erreur fetch Sheets:", err);
    return res.status(502).json({ error: "Impossible de charger le programme depuis Google Sheets" });
  }
}
