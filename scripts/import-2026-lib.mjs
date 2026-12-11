// Fonctions pures d'import 2026 (L1.5) — réutilisent exactement les mêmes noms de colonnes
// et règles de slug que `api/_sheets.ts` et `api/program.ts`.

export const SHEETS_2026 = {
  expositions: {
    id: "1nNHSqXRpS4YOJ58tFtaTyizhR2J-Us9Uyx3rh99G_GE",
    gid: "2034614073",
  },
  concerts: {
    id: "1bGPyPmm0BLo23JTZ_zMn_OY6x88nrUBfnpIKCTAVl2U",
    gid: "1948932501",
  },
};

export const PUBLIC_VENUES_2026 = [
  { public_location_id: "quai-turenne-8", name: "8 quai Turenne", is_concert_venue: false },
  { public_location_id: "quai-turenne-9", name: "9 quai Turenne / 11 rue Kervégan", is_concert_venue: false },
  { public_location_id: "quai-turenne-9-concert", name: "Cour ovale (concerts)", is_concert_venue: true },
  { public_location_id: "quai-turenne-10", name: "10 quai Turenne", is_concert_venue: false },
  { public_location_id: "rue-kervegan-17", name: "17 rue Kervégan", is_concert_venue: false },
  { public_location_id: "quai-turenne-11", name: "11 quai Turenne", is_concert_venue: false },
  { public_location_id: "allee-duguay-trouin-11", name: "11 allée Duguay-Trouin", is_concert_venue: false },
  { public_location_id: "allee-duguay-trouin-15", name: "15 allée Duguay-Trouin", is_concert_venue: false },
  { public_location_id: "allee-duguay-trouin-16", name: "16 allée Duguay-Trouin", is_concert_venue: false },
  { public_location_id: "rue-kervegan-32", name: "32 rue Kervégan", is_concert_venue: false },
  { public_location_id: "rue-duguesclin", name: "Rue Duguesclin", is_concert_venue: false },
  { public_location_id: "quai-turenne-12", name: "12 quai Turenne", is_concert_venue: false },
  { public_location_id: "place-petite-hollande-3", name: "3 place de la Petite Hollande", is_concert_venue: false },
  { public_location_id: "quai-turenne-13", name: "13 quai Turenne", is_concert_venue: false },
  { public_location_id: "allee-duguay-trouin-12", name: "12 allée Duguay-Trouin", is_concert_venue: false },
  { public_location_id: "allee-duguay-trouin-9-10", name: "9-10 allée Duguay-Trouin", is_concert_venue: false },
];

export function csvUrl(id, gid) {
  return `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&gid=${gid}`;
}

export function normalizeEmail(raw) {
  const s = String(raw || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : "";
}

export function slugify(v) {
  return (
    String(v || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "anonyme"
  );
}

export function ensureUniqueId(base, used) {
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let i = 2;
  while (used.has(`${base}-${i}`)) i += 1;
  const id = `${base}-${i}`;
  used.add(id);
  return id;
}

export function pick(row, ...keys) {
  for (const key of keys) {
    const direct = row[key];
    if (direct !== undefined && String(direct).trim() !== "") return String(direct).trim();
    const lk = key.toLowerCase();
    for (const rk of Object.keys(row)) {
      if (rk.toLowerCase() === lk) {
        const v = row[rk];
        if (v !== undefined && String(v).trim() !== "") return String(v).trim();
      }
    }
  }
  return "";
}

export function mergeEditions(existing, yearToAdd) {
  const set = new Set(Array.isArray(existing) ? existing : []);
  set.add(yearToAdd);
  return Array.from(set).sort((a, b) => a - b);
}

/**
 * Construit le plan d'import complet (people + artist_profiles + liens) depuis les lignes CSV
 * des expositions et des concerts 2026. Pure et déterministe.
 */
export function buildImportPlan2026(expoRows, concertRows) {
  const usedSlugs = new Set();
  /** @type {Map<string, { email: string, full_name: string, phone: string }>} */
  const peopleByEmail = new Map();
  /** @type {Array<{ slug: string, display_name: string, proposition_type: string, discipline: string, presentation: string, website: string, instagram: string, facebook: string, photo_path: string | null, past_editions: number[], email: string }>} */
  const profiles = [];

  function registerPerson(email, fullName, phone) {
    if (!email) return;
    const prev = peopleByEmail.get(email);
    if (!prev) {
      peopleByEmail.set(email, { email, full_name: fullName, phone });
    } else {
      if (!prev.full_name && fullName) prev.full_name = fullName;
      if (!prev.phone && phone) prev.phone = phone;
    }
  }

  for (const row of expoRows || []) {
    const displayName = pick(row, "Prénom et Nom de l'artiste", "Prénom et Nom", "Nom de l'artiste");
    if (!displayName) continue;

    const email = normalizeEmail(pick(row, "Adresse e-mail", "Email", "E-mail"));
    const phone = pick(row, "Téléphone", "Numéro de téléphone", "Tel");
    registerPerson(email, displayName, phone);

    const slug = ensureUniqueId(slugify(displayName), usedSlugs);
    const category = pick(row, "Type d'évènement", "Type d'événement", "Type d'evenement", "Type", "Discipline");

    profiles.push({
      slug,
      display_name: displayName,
      proposition_type: "Exposition",
      discipline: category || "Exposition",
      presentation: pick(row, "Deux lignes pour vous présenter", "Présentation"),
      website: pick(row, "Site internet (si vous en avez un)", "Site internet", "Website"),
      instagram: pick(row, "Compte Instagram (si vous en avez un)", "Compte Instagram", "Instagram"),
      facebook: pick(row, "Compte Facebook (si vous en avez un)", "Compte Facebook", "Facebook"),
      photo_path: pick(row, "Photo", "Lien photo") || null,
      past_editions: [2026],
      email,
    });
  }

  for (const row of concertRows || []) {
    const displayName = pick(row, "Nom du groupe", "Groupe", "Nom");
    if (!displayName) continue;

    const email = normalizeEmail(pick(row, "Email", "Adresse e-mail", "E-mail"));
    const phone = pick(row, "Téléphone", "Numéro de téléphone", "Tel");
    const contactName = pick(row, "Contact", "Nom du contact") || displayName;
    registerPerson(email, contactName, phone);

    const slug = ensureUniqueId(slugify(displayName), usedSlugs);
    const category = pick(row, "Type d'évènement", "Type d'événement", "Type d'evenement", "Type", "Style");
    const photo = pick(row, "Liens vers une photo", "Photo 1");

    profiles.push({
      slug,
      display_name: displayName,
      proposition_type: "Concert / musique",
      discipline: category || "Concert",
      presentation: pick(row, "Présentation"),
      website: pick(row, "Site internet", "Website"),
      instagram: pick(row, "Compte Instagram", "Instagram"),
      facebook: pick(row, "Compte Facebook", "Facebook"),
      photo_path: photo || null,
      past_editions: [2026],
      email,
    });
  }

  // Compter les comptes multi-fiches
  const countsByEmail = new Map();
  for (const p of profiles) {
    if (!p.email) continue;
    countsByEmail.set(p.email, (countsByEmail.get(p.email) || 0) + 1);
  }
  const multiProfileEmails = Array.from(countsByEmail.entries()).filter(([, c]) => c > 1).length;
  const profilesWithoutEmail = profiles.filter((p) => !p.email).length;

  return {
    people: Array.from(peopleByEmail.values()),
    profiles,
    venues: PUBLIC_VENUES_2026,
    stats: {
      peopleCount: peopleByEmail.size,
      profilesCount: profiles.length,
      expoCount: profiles.filter((p) => p.proposition_type === "Exposition").length,
      concertCount: profiles.filter((p) => p.proposition_type === "Concert / musique").length,
      multiProfileEmails,
      profilesWithoutEmail,
      venuesCount: PUBLIC_VENUES_2026.length,
    },
  };
}
