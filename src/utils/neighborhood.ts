// Voisinage d'un événement ou d'un bâtiment, calculé à partir des données
// existantes uniquement : horaires des événements (champ `time`), jours de
// présence (`days`) et coordonnées GPS des lieux (`gps`).
//
// Rien ici n'invente de donnée. Le temps de marche est une estimation (vitesse
// de marche moyenne), à présenter comme telle dans l'interface.

import { Event } from "@/data/events";
import { Location } from "@/data/locations";
import { calculateDistance } from "@/utils/proximity";
import { parseTimeRange, eventStatusToday, currentFestivalDay } from "@/utils/eventSchedule";
import { timeWithoutDays } from "@/utils/groupEventsByDay";

/** Heure de début seule, pour les listes serrées : « 18h30 - 20h00 » → « 18h30 ». */
export function startLabel(time: string): string {
  return timeWithoutDays(time).split(/\s*[-–]\s*/)[0];
}

/** Vitesse de marche moyenne utilisée pour l'estimation (≈ 4,8 km/h). */
export const WALKING_SPEED_M_PER_MIN = 80;

export type FestivalDay = "samedi" | "dimanche";
const DAY_ORDER: Record<FestivalDay, number> = { samedi: 0, dimanche: 1 };

/** Heure de début en minutes depuis minuit, ou null si l'horaire est illisible. */
export function startMinutesOf(event: Event): number | null {
  return parseTimeRange(event.time)?.startMinutes ?? null;
}

/**
 * Tri stable : jour (samedi puis dimanche), puis heure de début.
 * Les événements sans horaire lisible passent après les autres du même jour.
 */
export function sortByDayAndStart(events: Event[]): Event[] {
  const firstDay = (e: Event): number => {
    const days = (e.days ?? []) as FestivalDay[];
    const order = days.map((d) => DAY_ORDER[d] ?? 9);
    return order.length ? Math.min(...order) : 9;
  };
  return [...events].sort((a, b) => {
    const dayDiff = firstDay(a) - firstDay(b);
    if (dayDiff !== 0) return dayDiff;
    const sa = startMinutesOf(a) ?? Number.POSITIVE_INFINITY;
    const sb = startMinutesOf(b) ?? Number.POSITIVE_INFINITY;
    if (sa !== sb) return sa - sb;
    return a.id.localeCompare(b.id);
  });
}

export type DayNeighbours = {
  day: FestivalDay;
  /** Le dernier événement du même lieu qui commence avant celui-ci ce jour-là. */
  before: Event | null;
  /** Le premier événement du même lieu qui commence après celui-ci ce jour-là. */
  after: Event | null;
};

/**
 * Pour chaque jour de présence de `event`, l'événement précédent et le suivant
 * au même endroit. Les jours sans voisin sont omis. Les horaires d'égalité
 * (deux événements au même moment) ne sont ni « avant » ni « après ».
 */
export function neighboursByDay(event: Event, eventsAtLocation: Event[]): DayNeighbours[] {
  const start = startMinutesOf(event);
  if (start === null) return [];

  const result: DayNeighbours[] = [];
  for (const day of (event.days ?? []) as FestivalDay[]) {
    if (!(day in DAY_ORDER)) continue;

    const sameDay = eventsAtLocation.filter(
      (other) =>
        other.id !== event.id &&
        (other.days ?? []).includes(day) &&
        startMinutesOf(other) !== null
    );

    let before: Event | null = null;
    let after: Event | null = null;
    for (const other of sameDay) {
      const s = startMinutesOf(other)!;
      if (s < start && (!before || s > startMinutesOf(before)!)) before = other;
      if (s > start && (!after || s < startMinutesOf(after)!)) after = other;
    }

    if (before || after) result.push({ day, before, after });
  }
  return result;
}

/** Minutes de marche estimées pour une distance en mètres (au moins 1 min). */
export function walkingMinutes(meters: number): number {
  return Math.max(1, Math.round(meters / WALKING_SPEED_M_PER_MIN));
}

export type NearbyLocation = {
  location: Location;
  meters: number;
  minutes: number;
};

/**
 * Bâtiments proches d'un bâtiment, du plus proche au plus loin. Exclut le
 * bâtiment lui-même et les fiches « doublons » qui portent le même nom (les
 * lieux de concert et d'exposition partagent parfois une même adresse).
 */
export function nearbyLocations(
  origin: Location,
  candidates: Location[],
  options: { limit?: number; maxMeters?: number } = {}
): NearbyLocation[] {
  const { limit = 4, maxMeters = 600 } = options;
  if (!origin.gps) return [];

  const seenNames = new Set<string>([origin.name]);
  const result: NearbyLocation[] = [];

  for (const location of candidates) {
    if (location.id === origin.id || !location.gps) continue;
    if (seenNames.has(location.name)) continue;

    const meters = calculateDistance(
      origin.gps.latitude,
      origin.gps.longitude,
      location.gps.latitude,
      location.gps.longitude
    );
    if (meters > maxMeters) continue;

    seenNames.add(location.name);
    result.push({ location, meters, minutes: walkingMinutes(meters) });
  }

  return result.sort((a, b) => a.meters - b.meters).slice(0, limit);
}

/**
 * Prochain événement d'une liste. Pendant le week-end du festival : le premier
 * qui est à venir ou en cours aujourd'hui, sinon le premier de demain. Hors
 * festival, le premier de la programme (pas de « maintenant » à comparer).
 */
export function nextEvent(events: Event[], now: Date = new Date()): Event | null {
  const sorted = sortByDayAndStart(events);
  if (!currentFestivalDay(now)) return sorted[0] ?? null;

  const today = sorted.find((e) => {
    const status = eventStatusToday(e, now);
    return status === "upcoming" || status === "ongoing";
  });
  if (today) return today;

  return sorted.find((e) => eventStatusToday(e, now) === "tomorrow") ?? null;
}
