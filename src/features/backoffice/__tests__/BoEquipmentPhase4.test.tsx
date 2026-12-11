import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  buildEquipmentMatrix,
  computeEquipmentArbitration,
  type CatalogItemRow,
} from "../../../../api/_bo/equipmentHandlers";
import {
  buildCityOrderPdf,
  buildOrderFilename,
  DEFAULT_ORDER_FORM_META,
} from "../../../../api/_bo/orderPdf";

const SAMPLE_CATALOG: CatalogItemRow[] = [
  { id: "1", code: "table", city_ref: "01", label: "Table pliante", dimensions: "2 m × 0,70 m — 8 personnes", city_stock: 20, sort_order: 1, active: true },
  { id: "2", code: "chaise", city_ref: "03", label: "Chaise pliante sans attache", dimensions: "", city_stock: 80, sort_order: 2, active: true },
  { id: "3", code: "banc", city_ref: "05", label: "Banc pliant", dimensions: "2 m — 4 personnes", city_stock: 40, sort_order: 3, active: true },
  { id: "4", code: "grille", city_ref: "06", label: "Grille d'exposition", dimensions: "2 m × 1,20 m", city_stock: 10, sort_order: 4, active: true },
];

describe("Phase 4 — Matériel, Arbitrage, Matrice 2 points & PDF Ville de Nantes", () => {
  it("calcule l'arbitrage en incluant les besoins collectifs (ex. 34 bancs Concerts)", () => {
    const arb = computeEquipmentArbitration(
      SAMPLE_CATALOG,
      [
        { mode: "custom", requested_items: { grille: 7, banc: 4 }, granted_items: null },
        { mode: "custom", requested_items: { grille: 5, banc: 4 }, granted_items: null },
        { mode: "none", requested_items: { grille: 10 }, granted_items: null },
      ],
      [{ items: { banc: 34 } }]
    );

    // Grilles : 7 + 5 = 12 > stock 10
    const grille = arb.lines.find((l) => l.code === "grille")!;
    expect(grille.requestedTotal).toBe(12);
    expect(grille.exceedsStock).toBe(true);

    // Bancs : 4 + 4 + 34 (Concerts) = 42 > stock 40
    const banc = arb.lines.find((l) => l.code === "banc")!;
    expect(banc.requestedTotal).toBe(42);
    expect(banc.exceedsStock).toBe(true);
    expect(arb.hasAnyOverGrant).toBe(true);
    expect(arb.overStock.map((l) => l.code)).toEqual(["banc", "grille"]);
  });

  it("construit la matrice groupée par Point 1 et Point 2 avec sous-totaux et grand total", () => {
    const matrix = buildEquipmentMatrix({
      venues: [
        { id: "v1", name: "16 allée Duguay Trouin", address: "", deliveryPoint: "Point 1", referentName: "Ph. Chatel", referentEmail: "ph@ex.fr" },
        { id: "v2", name: "Cour ovale", address: "", deliveryPoint: "Point 2", referentName: "Émilie R.", referentEmail: "em@ex.fr" },
        { id: "v3", name: "8 quai Turenne", address: "", deliveryPoint: "Point 2", referentName: "Julien F.", referentEmail: "jf@ex.fr" },
      ],
      requests: [
        { id: "r1", artistName: "Nantes Grand Angle", venueId: "v1", mode: "custom", requested_items: { table: 1, grille: 5 }, granted_items: null, comment: "" },
        { id: "r2", artistName: "Claire Mahé", venueId: "v3", mode: "custom", requested_items: { chaise: 2, grille: 4 }, granted_items: { chaise: 2, grille: 3 }, comment: "" },
      ],
      collectiveAllocations: [
        { id: "c1", venueId: "v2", label: "Concert", items: { banc: 34 }, notes: "Annuel" },
      ],
    });

    expect(matrix.deliveryPoints).toHaveLength(2);
    expect(matrix.deliveryPoints[0].deliveryPoint).toBe("Point 1");
    expect(matrix.deliveryPoints[0].totals).toEqual({ table: 1, grille: 5 });
    expect(matrix.deliveryPoints[1].deliveryPoint).toBe("Point 2");
    expect(matrix.deliveryPoints[1].totals).toEqual({ banc: 34, chaise: 2, grille: 3 });
    expect(matrix.grandTotals).toEqual({ table: 1, grille: 8, banc: 34, chaise: 2 });
  });

  it("nomme le PDF selon la convention officielle Ville de Nantes", () => {
    expect(buildOrderFilename("1 Hall 1 Artiste", "2027-09-19", "all")).toBe(
      "MATERIEL_1HALL1ARTISTE_20270919.pdf"
    );
    expect(buildOrderFilename("1 Hall 1 Artiste", "2027-09-19", "Point 1")).toBe(
      "MATERIEL_1HALL1ARTISTE_20270919_POINT1.pdf"
    );
  });

  it("génère un PDF Ville de Nantes valide (1 page par point + 1 page annexe)", async () => {
    const matrix = buildEquipmentMatrix({
      venues: [
        { id: "v1", name: "16 allée Duguay Trouin", address: "", deliveryPoint: "Point 1", referentName: "Ph. Chatel", referentEmail: "" },
        { id: "v2", name: "Cour ovale — Cœur de l'île", address: "", deliveryPoint: "Point 2", referentName: "Émilie R.", referentEmail: "" },
      ],
      requests: [
        { id: "r1", artistName: "Claire Mahé", venueId: "v1", mode: "custom", requested_items: { table: 1, grille: 5 }, granted_items: null, comment: "" },
      ],
      collectiveAllocations: [
        { id: "c1", venueId: "v2", label: "Concert", items: { banc: 34 }, notes: "" },
      ],
    });

    const bytes = await buildCityOrderPdf({
      edition: {
        year: 2027,
        label: "Édition 2027",
        delivery_date: "2027-09-18",
        festival_day1_date: "2027-09-19",
        festival_day2_date: "2027-09-20",
        return_date: "2027-09-21",
      },
      meta: DEFAULT_ORDER_FORM_META,
      catalog: SAMPLE_CATALOG,
      deliveryPoints: matrix.deliveryPoints,
      pointFilter: "all",
      generatedAtIso: "2027-05-10T10:00:00Z",
    });

    expect(bytes.byteLength).toBeGreaterThan(1000);
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    expect(header).toBe("%PDF-");

    const loaded = await PDFDocument.load(bytes);
    // Page 1 (Point 1) + Page 2 (Point 2) + Page 3 (Annexe paysage)
    expect(loaded.getPageCount()).toBe(3);
  });
});
