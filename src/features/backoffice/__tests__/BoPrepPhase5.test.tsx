import { describe, expect, it } from "vitest";
import { buildChecklistFromFacts, type VenueFactInput } from "../../../../api/_bo/prepHandlers";

const HALL_8_FACTS: VenueFactInput[] = [
  { id: "f1", category: "lighting", label: "Lumière sur minuterie", details: "Prévoir éclairage d'appoint.", requires_electricity: false, sort_order: 1 },
  { id: "f2", category: "power", label: "Prise éloignée", details: "Prévoir rallonge 10 m et gaffer.", requires_electricity: true, sort_order: 2 },
  { id: "f3", category: "hanging", label: "Pas de perçage dans les murs", details: "Accrochage sur grilles uniquement.", requires_electricity: false, sort_order: 3 },
  { id: "f4", category: "night", label: "Hall non surveillé la nuit", details: "Démonter le samedi soir.", requires_electricity: false, sort_order: 4 },
];

describe("Phase 5 — Règles de génération J-30 (buildChecklistFromFacts)", () => {
  it("masque automatiquement les contraintes électriques quand l'artiste n'a pas demandé d'électricité", () => {
    const items = buildChecklistFromFacts(HALL_8_FACTS, {
      needsElectricity: false,
      nightStorageNeeded: false,
      grantedItems: {},
    });

    expect(items.map((i) => i.label)).toEqual([
      "Lumière sur minuterie",
      "Pas de perçage dans les murs",
      "Hall non surveillé la nuit",
    ]);
    expect(items.some((i) => i.label.includes("Prise"))).toBe(false);
  });

  it("inclut les contraintes électriques et le rappel crochets S quand grilles + électricité sont demandées", () => {
    const items = buildChecklistFromFacts(HALL_8_FACTS, {
      needsElectricity: true,
      nightStorageNeeded: true,
      grantedItems: { grille: 3, chaise: 1 },
    });

    expect(items.some((i) => i.label === "Prise éloignée")).toBe(true);
    expect(items.some((i) => i.label.includes("crochets S"))).toBe(true);
    // Ne duplique pas le point nuit si un venue_fact 'night' existe déjà
    expect(items.filter((i) => i.label.toLowerCase().includes("nuit") || i.label.includes("samedi soir"))).toHaveLength(1);
  });

  it("ajoute le point rangement samedi soir si nightStorageNeeded=true et aucun fait 'night'", () => {
    const items = buildChecklistFromFacts(
      HALL_8_FACTS.filter((f) => f.category !== "night"),
      { needsElectricity: false, nightStorageNeeded: true, grantedItems: { table: 1 } }
    );

    expect(items.some((i) => i.label === "Organiser le rangement du samedi soir")).toBe(true);
    expect(items.some((i) => i.label.includes("nappe"))).toBe(true);
  });
});
