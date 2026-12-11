// Pont Back-office 2027 (Supabase) -> Site public (/api/program).
// Garantit zéro ressaisie : les artistes retenus + placés et les créneaux concerts validés
// alimentent directement le programme et la carte interactive publique lorsque
// `editions.program_source = 'supabase'`.

import { getSupabaseAdmin, isSupabaseConfigured } from "./db.js";

const EXPO_HOURS = "12h00 - 19h00";

function formatExpoTime(days: string[]): string {
  if (days.includes("samedi") && days.includes("dimanche")) return `${EXPO_HOURS}, samedi et dimanche`;
  if (days.includes("samedi")) return `${EXPO_HOURS}, samedi`;
  if (days.includes("dimanche")) return `${EXPO_HOURS}, dimanche`;
  return EXPO_HOURS;
}

function daysFromMode(mode: string): string[] {
  if (mode === "sat") return ["samedi"];
  if (mode === "sun") return ["dimanche"];
  return ["samedi", "dimanche"];
}

export interface PublicProgramPayload {
  artists: Array<Record<string, unknown>>;
  events: Array<Record<string, unknown>>;
}

/**
 * Fonction pure transformant les données Supabase en payload `/api/program` exact.
 */
export function buildPublicProgramFromRows(input: {
  applications: Array<Record<string, unknown>>;
  profilesById: Map<string, Record<string, unknown>>;
  placementsByAppId: Map<string, Record<string, unknown>>;
  venuesById: Map<string, Record<string, unknown>>;
  validatedBookings: Array<{
    application_id: string;
    day_code: "sat" | "sun";
    start_time: string;
    end_time: string;
    venue_id: string;
  }>;
}): PublicProgramPayload {
  const artists: Array<Record<string, unknown>> = [];
  const events: Array<Record<string, unknown>> = [];

  const bookingsByAppId = new Map<string, typeof input.validatedBookings>();
  for (const b of input.validatedBookings) {
    const list = bookingsByAppId.get(b.application_id) ?? [];
    list.push(b);
    bookingsByAppId.set(b.application_id, list);
  }

  for (const app of input.applications) {
    const appId = String(app.id);
    const prof = input.profilesById.get(String(app.artist_profile_id));
    if (!prof) continue;

    const artistId = String(prof.slug || prof.id);
    const name = String(prof.display_name || "Artiste");
    const isConcert = app.proposition_type === "Concert / musique";
    const image = (prof.photo_path as string | null) || undefined;

    if (isConcert) {
      const appBookings = bookingsByAppId.get(appId) ?? [];
      if (appBookings.length === 0) continue;

      artists.push({
        id: artistId,
        name,
        type: "concert",
        category: String(app.discipline || "Concert"),
        title: name,
        presentation: String(prof.presentation || "") || undefined,
        instagram: String(prof.instagram || "") || undefined,
        facebook: String(prof.facebook || "") || undefined,
        website: String(prof.website || "") || undefined,
        image,
      });

      for (const b of appBookings) {
        const venue = input.venuesById.get(b.venue_id);
        const locationId = String(venue?.public_location_id || "quai-turenne-9-concert");
        const day = b.day_code === "sat" ? "samedi" : "dimanche";
        const time = `${b.start_time.slice(0, 5).replace(":", "h")} - ${b.end_time.slice(0, 5).replace(":", "h")}`;
        events.push({
          id: `concert-${artistId}-${day}-${b.start_time.slice(0, 5).replace(":", "")}`,
          artistId,
          title: name,
          time,
          days: [day],
          locationId,
          locationName: String(venue?.name || locationId),
          artistName: name,
          type: "concert",
          category: String(app.discipline || "Concert"),
          ...(image ? { image, imageUrl: image } : {}),
        });
      }
    } else {
      const placement = input.placementsByAppId.get(appId);
      if (!placement) continue;
      const venue = input.venuesById.get(String(placement.venue_id));
      const locationId = String(venue?.public_location_id || "");
      if (!locationId) continue;

      const days = daysFromMode(String(app.days_mode || "both"));
      const title = String(app.expo_title || "") || name;

      artists.push({
        id: artistId,
        name,
        type: "exposition",
        category: String(app.discipline || app.proposition_type || "Exposition"),
        title,
        presentation: String(prof.presentation || "") || undefined,
        instagram: String(prof.instagram || "") || undefined,
        facebook: String(prof.facebook || "") || undefined,
        website: String(prof.website || "") || undefined,
        image,
      });

      events.push({
        id: `expo-${artistId}`,
        artistId,
        title,
        time: formatExpoTime(days),
        days,
        locationId,
        locationName: String(venue?.name || locationId),
        artistName: name,
        type: "exposition",
        category: String(app.discipline || app.proposition_type || "Exposition"),
        ...(image ? { image, imageUrl: image } : {}),
      });
    }
  }

  return { artists, events };
}

/**
 * Retourne `{ artists, events }` depuis Supabase si l'édition active a `program_source = 'supabase'`,
 * ou `null` pour laisser `/api/program` utiliser la source Google Sheets historique.
 */
export async function loadPublicProgramFromSupabase(): Promise<PublicProgramPayload | null> {
  if (!isSupabaseConfigured()) return null;

  try {
    const db = getSupabaseAdmin();
    const { data: edition } = await db
      .from("editions")
      .select("id, program_source")
      .neq("status", "archived")
      .order("year", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!edition || edition.program_source !== "supabase") {
      return null;
    }

    const [{ data: apps }, { data: venues }, { data: slots }, { data: bookings }] = await Promise.all([
      db
        .from("applications")
        .select("id, artist_profile_id, proposition_type, discipline, expo_title, days_mode")
        .eq("edition_id", edition.id)
        .eq("status", "retained"),
      db.from("venues").select("id, name, public_location_id").eq("active", true),
      db
        .from("concert_slots")
        .select("id, day_code, start_time, end_time, venue_id")
        .eq("edition_id", edition.id),
      db
        .from("slot_bookings")
        .select("application_id, concert_slot_id")
        .eq("status", "validated"),
    ]);

    const retainedApps = apps ?? [];
    const appIds = retainedApps.map((a) => String(a.id));
    const profileIds = Array.from(new Set(retainedApps.map((a) => String(a.artist_profile_id))));

    const [{ data: profiles }, { data: placements }] = await Promise.all([
      profileIds.length > 0
        ? db
            .from("artist_profiles")
            .select("id, slug, display_name, presentation, photo_path, website, instagram, facebook")
            .in("id", profileIds)
        : Promise.resolve({ data: [] }),
      appIds.length > 0
        ? db.from("placements").select("application_id, venue_id, status").in("application_id", appIds)
        : Promise.resolve({ data: [] }),
    ]);

    const slotById = new Map((slots ?? []).map((s) => [String(s.id), s]));
    const validatedBookings = (bookings ?? [])
      .map((b) => {
        const s = slotById.get(String(b.concert_slot_id));
        if (!s) return null;
        return {
          application_id: String(b.application_id),
          day_code: s.day_code as "sat" | "sun",
          start_time: String(s.start_time),
          end_time: String(s.end_time),
          venue_id: String(s.venue_id),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return buildPublicProgramFromRows({
      applications: retainedApps as Array<Record<string, unknown>>,
      profilesById: new Map((profiles ?? []).map((p) => [String(p.id), p as Record<string, unknown>])),
      placementsByAppId: new Map((placements ?? []).map((p) => [String(p.application_id), p as Record<string, unknown>])),
      venuesById: new Map((venues ?? []).map((v) => [String(v.id), v as Record<string, unknown>])),
      validatedBookings,
    });
  } catch (err) {
    console.warn("[programBridge] Repli sur Google Sheets suite à erreur Supabase:", err);
    return null;
  }
}
