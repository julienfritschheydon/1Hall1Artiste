import { describe, it, expect } from "vitest";
import { Event } from "@/data/events";
import { Location } from "@/data/locations";
import {
  neighboursByDay,
  nearbyLocations,
  nextEvent,
  sortByDayAndStart,
  walkingMinutes,
  startLabel,
} from "@/utils/neighborhood";

describe("startLabel", () => {
  it("ne garde que l'heure de début", () => {
    expect(startLabel("18h30 - 20h00")).toBe("18h30");
    expect(startLabel("12h00 - 19h00, samedi")).toBe("12h00");
    expect(startLabel("14:00 – 14:30")).toBe("14:00");
  });
});

function evt(partial: Partial<Event>): Event {
  return {
    id: "e1",
    artistId: "a1",
    title: "Titre",
    time: "18h30 - 20h00",
    days: ["samedi"],
    locationId: "cour-ovale",
    locationName: "Cour ovale",
    artistName: "Artiste",
    type: "concert",
    ...partial,
  };
}

function loc(id: string, name: string, lat: number, lng: number): Location {
  return {
    id,
    name,
    x: 0,
    y: 0,
    description: "",
    gps: { latitude: lat, longitude: lng },
  };
}

describe("neighboursByDay", () => {
  const semaphore = evt({ id: "s", title: "Semaphore", time: "17h00 - 18h00" });
  const trio = evt({ id: "t", title: "Trio Lune", time: "18h30 - 20h00" });
  const ilse = evt({ id: "i", title: "Ilse Parrot", time: "20h00 - 21h00" });

  it("retourne l'événement précédent et le suivant le même jour", () => {
    const result = neighboursByDay(trio, [semaphore, ilse]);
    expect(result).toEqual([{ day: "samedi", before: semaphore, after: ilse }]);
  });

  it("ignore les événements d'un autre lieu (absents de la liste fournie) et d'un autre jour", () => {
    const dimanche = evt({ id: "d", time: "19h00 - 20h00", days: ["dimanche"] });
    const result = neighboursByDay(trio, [dimanche]);
    expect(result).toEqual([]);
  });

  it("ne renvoie rien si l'horaire de l'événement est illisible", () => {
    const flou = evt({ id: "f", time: "bientôt" });
    expect(neighboursByDay(flou, [semaphore, ilse])).toEqual([]);
  });

  it("omet un jour sans voisin", () => {
    const result = neighboursByDay(trio, [semaphore]);
    expect(result).toEqual([{ day: "samedi", before: semaphore, after: null }]);
  });

  it("n'attribue ni « avant » ni « après » à un horaire identique", () => {
    const simultane = evt({ id: "x", time: "18h30 - 19h30" });
    expect(neighboursByDay(trio, [simultane])).toEqual([]);
  });
});

describe("sortByDayAndStart", () => {
  it("trie samedi avant dimanche puis par heure", () => {
    const a = evt({ id: "a", time: "10h00 - 11h00", days: ["dimanche"] });
    const b = evt({ id: "b", time: "15h00 - 16h00", days: ["samedi"] });
    const c = evt({ id: "c", time: "09h00 - 10h00", days: ["samedi"] });
    expect(sortByDayAndStart([a, b, c]).map((e) => e.id)).toEqual(["c", "b", "a"]);
  });
});

describe("walkingMinutes", () => {
  it("convertit une distance en minutes de marche estimées, au moins 1 min", () => {
    expect(walkingMinutes(0)).toBe(1);
    expect(walkingMinutes(240)).toBe(3);
    expect(walkingMinutes(500)).toBe(6);
  });
});

describe("nearbyLocations", () => {
  const origin = loc("a", "8 quai Turenne", 47.2127, -1.5547);

  it("renvoie les bâtiments proches triés, sans l'origine ni les doublons de nom", () => {
    const proche = loc("b", "Hall des Arts", 47.2129, -1.5547); // ~22 m
    const doublon = loc("c", "8 quai Turenne", 47.2128, -1.5547); // même nom
    const loin = loc("d", "Halle Feydeau", 47.2200, -1.5547); // > 600 m
    const result = nearbyLocations(origin, [origin, proche, doublon, loin]);
    expect(result.map((n) => n.location.id)).toEqual(["b"]);
    expect(result[0].minutes).toBe(1);
  });

  it("renvoie une liste vide si le bâtiment n'a pas de coordonnées", () => {
    const sans = { ...origin, gps: undefined };
    expect(nearbyLocations(sans, [loc("b", "X", 47.2129, -1.5547)])).toEqual([]);
  });

  it("respecte la limite demandée", () => {
    const voisins = [1, 2, 3, 4, 5].map((i) =>
      loc(`v${i}`, `Bâtiment ${i}`, 47.2127 + i * 0.0002, -1.5547)
    );
    expect(nearbyLocations(origin, voisins, { limit: 2 })).toHaveLength(2);
  });
});

describe("nextEvent", () => {
  it("hors week-end du festival, renvoie le premier événement de la programme", () => {
    const lundi = new Date(2020, 0, 6, 12, 0);
    const tard = evt({ id: "tard", time: "20h00 - 21h00", days: ["samedi"] });
    const tot = evt({ id: "tot", time: "10h00 - 11h00", days: ["samedi"] });
    expect(nextEvent([tard, tot], lundi)?.id).toBe("tot");
  });

  it("renvoie null si la liste est vide", () => {
    expect(nextEvent([])).toBeNull();
  });
});
