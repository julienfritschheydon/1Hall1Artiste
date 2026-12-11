import { describe, it, expect } from "vitest";
import { buildImportPlan2026, mergeEditions } from "../../../scripts/import-2026-lib.mjs";

describe("L1.5 — Import 2026 (scripts/import-2026-lib.mjs)", () => {
  it("déduplique les comptes par e-mail et gère les comptes multi-fiches", () => {
    const expos = [
      {
        "Prénom et Nom de l'artiste": "Claire Mahé",
        "Adresse e-mail": "  Claire.Mahe@Exemple.FR ",
        "Type d'évènement": "Peinture",
        "Deux lignes pour vous présenter": "Peintre nantaise.",
        "Compte Instagram": "@claire.mahe",
      },
      {
        "Prénom et Nom de l'artiste": "Atelier Lune Rousse",
        "Adresse e-mail": "claire.mahe@exemple.fr",
        "Type d'évènement": "Gravure",
        "Deux lignes pour vous présenter": "Gravure sur tétrapak.",
      },
      {
        "Prénom et Nom de l'artiste": "Artiste Sans Mail",
        "Adresse e-mail": "",
        "Type d'évènement": "Sculpture",
      },
    ];

    const concerts = [
      {
        "Nom du groupe": "Chorale Label Diva",
        Email: "label.diva@exemple.fr",
        "Présentation": "Ensemble vocal.",
        "Liens vers une photo": "https://exemple.fr/diva.jpg",
      },
    ];

    const plan = buildImportPlan2026(expos, concerts);

    expect(plan.stats.peopleCount).toBe(2);
    expect(plan.stats.profilesCount).toBe(4);
    expect(plan.stats.expoCount).toBe(3);
    expect(plan.stats.concertCount).toBe(1);
    expect(plan.stats.multiProfileEmails).toBe(1);
    expect(plan.stats.profilesWithoutEmail).toBe(1);
    expect(plan.stats.venuesCount).toBeGreaterThanOrEqual(16);

    const slugs = plan.profiles.map((p) => p.slug);
    expect(slugs).toEqual([
      "claire-mahe",
      "atelier-lune-rousse",
      "artiste-sans-mail",
      "chorale-label-diva",
    ]);
  });

  it("fusionne past_editions de façon idempotente", () => {
    expect(mergeEditions([2025, 2026], 2026)).toEqual([2025, 2026]);
    expect(mergeEditions([2025], 2026)).toEqual([2025, 2026]);
    expect(mergeEditions([], 2026)).toEqual([2026]);
  });
});
