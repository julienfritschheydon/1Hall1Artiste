// L4.4 — Générateur de bon de commande PDF officiel Ville de Nantes (pdf-lib).
// Reprend la structure du formulaire PRETMATERIEL_NONELEC_FML :
// - 1 page formulaire par point de livraison (Point 1 / Point 2) avec son adresse de stockage
// - 1 page annexe de répartition par adresse, artiste/collectif et référent

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { CatalogItemRow, MatrixDeliveryPointBlock } from "./equipmentHandlers.js";

export interface OrderFormMeta {
  organizationName: string;
  responsibleName: string;
  responsiblePhone: string;
  responsibleEmail: string;
  delegateName: string;
  delegatePhone: string;
  delegateEmail: string;
  prefectureNumber: string;
  billingAddress: string;
  insuranceNumber: string;
  eventName: string;
  eventLocation: string;
  eventHoursStart: string;
  eventHoursEnd: string;
  recipientEmail: string;
  comments?: string;
  deliveryPoints: Record<string, { label: string; storageAddress: string }>;
}

export const DEFAULT_ORDER_FORM_META: OrderFormMeta = {
  organizationName: "Collectif Île Feydeau",
  responsibleName: "",
  responsiblePhone: "",
  responsibleEmail: "",
  delegateName: "",
  delegatePhone: "",
  delegateEmail: "",
  prefectureNumber: "",
  billingAddress: "",
  insuranceNumber: "",
  eventName: "1 Hall 1 Artiste",
  eventLocation: "Île Feydeau, Nantes",
  eventHoursStart: "10h00",
  eventHoursEnd: "19h00",
  recipientEmail: "DAEELE-Pret-Materiel@nantesmetropole.fr",
  comments: "",
  deliveryPoints: {
    "Point 1": {
      label: "Point 1 - Secteur Duguay-Trouin / Kervégan",
      storageAddress: "16 allée Duguay Trouin, 44000 Nantes",
    },
    "Point 2": {
      label: "Point 2 - Secteur Quai Turenne / Cour ovale",
      storageAddress: "8 quai Turenne, 44000 Nantes",
    },
  },
};

/**
 * Convertit le texte en caractères compatibles WinAnsi pour Helvetica standard de pdf-lib.
 */
function toWinAnsi(input: string): string {
  return String(input || "")
    .replace(/[—–]/g, "-")
    .replace(/×/g, "x")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/œ/g, "oe")
    .replace(/Œ/g, "OE")
    .replace(/…/g, "...")
    .replace(/\u00a0/g, " ")
    // Remplacer tout caractère hors Latin-1 imprimable
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
}

function formatFrDate(isoDate?: string | null): string {
  if (!isoDate) return "";
  const m = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(isoDate);
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function buildOrderFilename(eventName: string, startDate?: string | null, pointFilter?: string): string {
  const cleanEvent = (eventName || "1HALL1ARTISTE")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "");
  const cleanDate = String(startDate || "20270919").replace(/[^0-9]/g, "").slice(0, 8) || "20270919";
  const suffix =
    pointFilter && pointFilter !== "all"
      ? `_${pointFilter.toUpperCase().replace(/[^A-Z0-9]+/g, "")}`
      : "";
  return `MATERIEL_${cleanEvent}_${cleanDate}${suffix}.pdf`;
}

export interface BuildCityOrderPdfInput {
  edition: {
    year: number;
    label: string;
    delivery_date?: string | null;
    festival_day1_date?: string | null;
    festival_day2_date?: string | null;
    return_date?: string | null;
  };
  meta: OrderFormMeta;
  catalog: CatalogItemRow[];
  deliveryPoints: MatrixDeliveryPointBlock[];
  pointFilter?: string; // 'all' | 'Point 1' | 'Point 2'
  generatedAtIso?: string;
}

export async function buildCityOrderPdf(input: BuildCityOrderPdfInput): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const navy = rgb(0.1, 0.13, 0.22); // #1a2138
  const nantesBlue = rgb(0.0, 0.56, 0.8);
  const slate = rgb(0.35, 0.4, 0.5);
  const lightBg = rgb(0.95, 0.96, 0.98);
  const borderGray = rgb(0.78, 0.81, 0.86);

  const selectedPoints =
    input.pointFilter && input.pointFilter !== "all"
      ? input.deliveryPoints.filter((p) => p.deliveryPoint === input.pointFilter)
      : input.deliveryPoints;

  const pointsToRender =
    selectedPoints.length > 0
      ? selectedPoints
      : [{ deliveryPoint: "Point 1", venues: [], totals: {} }];

  const todayFr = formatFrDate((input.generatedAtIso || new Date().toISOString()).slice(0, 10));

  // 1 page formulaire officiel Ville de Nantes par point de livraison
  for (const pt of pointsToRender) {
    const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
    const { width, height } = page.getSize();
    const margin = 40;
    let y = height - 42;

    const ptMeta = input.meta.deliveryPoints?.[pt.deliveryPoint] || {
      label: pt.deliveryPoint,
      storageAddress: "",
    };

    // Bandeau titre
    page.drawRectangle({ x: margin, y: y - 38, width: width - margin * 2, height: 42, color: navy });
    page.drawText(toWinAnsi("DEMANDE DE PRÊT DE MATÉRIEL (hors électricité)"), {
      x: margin + 12,
      y: y - 16,
      size: 13,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    page.drawText(
      toWinAnsi("Ville de Nantes - B.A.T.I.I. / D.A.E.E.L.E. / Service Fêtes, Manifestations et Logistique"),
      {
        x: margin + 12,
        y: y - 31,
        size: 8.5,
        font,
        color: rgb(0.84, 0.9, 0.98),
      }
    );
    y -= 54;

    // Badge point de livraison
    page.drawRectangle({
      x: margin,
      y: y - 20,
      width: width - margin * 2,
      height: 22,
      color: lightBg,
      borderColor: nantesBlue,
      borderWidth: 1,
    });
    page.drawText(toWinAnsi(`POINT DE LIVRAISON : ${ptMeta.label || pt.deliveryPoint}`), {
      x: margin + 10,
      y: y - 13,
      size: 9.5,
      font: fontBold,
      color: navy,
    });
    y -= 34;

    // Bloc En-tête organisateur (champs exacts du formulaire 2025)
    const drawField = (label: string, value: string, xPos: number, yPos: number, maxW = 240) => {
      page.drawText(toWinAnsi(label), { x: xPos, y: yPos, size: 8, font: fontBold, color: slate });
      const val = toWinAnsi(value || "____________________________").slice(0, Math.floor(maxW / 4.8));
      page.drawText(val, { x: xPos, y: yPos - 11, size: 9.5, font, color: navy });
    };

    const col2 = width / 2 + 8;
    drawField("Structure organisatrice", input.meta.organizationName, margin, y, 250);
    drawField("Nom de la manifestation", `${input.meta.eventName} ${input.edition.year}`, col2, y, 240);
    y -= 28;

    drawField("Responsable de la structure", input.meta.responsibleName, margin, y, 250);
    drawField(
      "Tél. / Courriel responsable",
      [input.meta.responsiblePhone, input.meta.responsibleEmail].filter(Boolean).join(" - "),
      col2,
      y,
      250
    );
    y -= 28;

    drawField("Personne déléguée au suivi", input.meta.delegateName, margin, y, 250);
    drawField(
      "Tél. / Courriel délégué",
      [input.meta.delegatePhone, input.meta.delegateEmail].filter(Boolean).join(" - "),
      col2,
      y,
      250
    );
    y -= 28;

    drawField("N° Préfecture", input.meta.prefectureNumber, margin, y, 240);
    drawField("N° attestation assurance RC (à joindre)", input.meta.insuranceNumber, col2, y, 240);
    y -= 28;

    drawField("Adresse de facturation (si perte ou casse)", input.meta.billingAddress, margin, y, 500);
    y -= 28;

    drawField(
      "Dates de la manifestation",
      `Du ${formatFrDate(input.edition.festival_day1_date)} au ${formatFrDate(input.edition.festival_day2_date)}`,
      margin,
      y,
      250
    );
    drawField(
      "Horaires",
      `${input.meta.eventHoursStart || "10h00"} à ${input.meta.eventHoursEnd || "19h00"}`,
      col2,
      y,
      240
    );
    y -= 28;

    drawField("Lieu de la manifestation", input.meta.eventLocation, margin, y, 250);
    drawField("Livraison souhaitée / Mise à disposition", `OUI - ${formatFrDate(input.edition.delivery_date)}`, col2, y, 250);
    y -= 28;

    drawField(
      "Adresse du lieu de stockage sécurisé (ce point de livraison)",
      ptMeta.storageAddress || pt.venues.map((v) => v.venueName).join(", "),
      margin,
      y,
      510
    );
    y -= 34;

    // Tableau matériel officiel
    const tableW = width - margin * 2;
    page.drawRectangle({ x: margin, y: y - 20, width: tableW, height: 22, color: navy });
    page.drawText(toWinAnsi("N°"), { x: margin + 8, y: y - 13, size: 9, font: fontBold, color: rgb(1, 1, 1) });
    page.drawText(toWinAnsi("MATÉRIEL (livrable selon possibilités)"), {
      x: margin + 38,
      y: y - 13,
      size: 9,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    page.drawText(toWinAnsi("QUANTITÉ"), {
      x: width - margin - 66,
      y: y - 13,
      size: 9,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    y -= 22;

    for (let i = 0; i < input.catalog.length; i++) {
      const item = input.catalog[i];
      const qty = Number(pt.totals[item.code] || 0);
      const rowH = 24;
      if (i % 2 === 1) {
        page.drawRectangle({ x: margin, y: y - rowH, width: tableW, height: rowH, color: lightBg });
      }
      page.drawRectangle({
        x: margin,
        y: y - rowH,
        width: tableW,
        height: rowH,
        borderColor: borderGray,
        borderWidth: 0.5,
      });

      const refNum = item.city_ref || String(i + 1).padStart(2, "0");
      page.drawText(toWinAnsi(refNum), {
        x: margin + 8,
        y: y - 15,
        size: 9.5,
        font: fontBold,
        color: nantesBlue,
      });

      const desc = item.dimensions ? `${item.label} (${item.dimensions})` : item.label;
      page.drawText(toWinAnsi(desc), {
        x: margin + 38,
        y: y - 15,
        size: 9.5,
        font: qty > 0 ? fontBold : font,
        color: navy,
      });

      page.drawText(qty > 0 ? String(qty) : "-", {
        x: width - margin - 42,
        y: y - 15,
        size: 10.5,
        font: qty > 0 ? fontBold : font,
        color: qty > 0 ? navy : slate,
      });

      y -= rowH;
    }

    y -= 18;
    // Lieux regroupés sur ce point de livraison
    const venueNames = pt.venues.filter((v) => Object.keys(v.subtotals).length > 0).map((v) => v.venueName);
    if (venueNames.length > 0) {
      page.drawText(toWinAnsi(`Bâtiments desservis par ce point : ${venueNames.join(" / ")}`), {
        x: margin,
        y,
        size: 8.5,
        font,
        color: slate,
      });
      y -= 16;
    }

    if (input.meta.comments) {
      page.drawText(toWinAnsi(`Commentaires : ${input.meta.comments}`).slice(0, 110), {
        x: margin,
        y,
        size: 8.5,
        font,
        color: navy,
      });
      y -= 18;
    }

    // Pied de signature
    y = Math.min(y - 10, 120);
    page.drawLine({
      start: { x: margin, y: y + 12 },
      end: { x: width - margin, y: y + 12 },
      thickness: 0.5,
      color: borderGray,
    });
    page.drawText(toWinAnsi(`Date de la demande : ${todayFr}`), { x: margin, y: y - 4, size: 9, font, color: navy });
    page.drawText(
      toWinAnsi(`Demandeur : ${input.meta.delegateName || input.meta.responsibleName || input.meta.organizationName}`),
      { x: margin, y: y - 20, size: 9, font, color: navy }
    );
    page.drawText(toWinAnsi("Signature du demandeur :"), {
      x: width - margin - 180,
      y: y - 4,
      size: 9,
      font: fontBold,
      color: navy,
    });
    page.drawText(
      toWinAnsi("Rappel : joindre l'attestation d'assurance RC en cours de validité."),
      { x: margin, y: 36, size: 7.5, font, color: slate }
    );
  }

  // Page Annexe : Tableau récapitulatif par point, adresse, artiste et référent (style tableur)
  const annex = pdfDoc.addPage([841.89, 595.28]); // A4 paysage
  const { width: aw, height: ah } = annex.getSize();
  const am = 32;
  let ay = ah - 36;

  annex.drawText(
    toWinAnsi(`ANNEXE - RÉPARTITION PAR LIEU, ARTISTE ET RÉFÉRENT (${input.meta.eventName} ${input.edition.year})`),
    { x: am, y: ay, size: 11.5, font: fontBold, color: navy }
  );
  ay -= 22;

  const cols = input.catalog.slice(0, 8);
  const colVenueW = 200;
  const colQtyW = 48;
  const colRefX = am + colVenueW + cols.length * colQtyW + 8;

  // En-tête du tableau paysage
  annex.drawRectangle({ x: am, y: ay - 22, width: aw - am * 2, height: 24, color: navy });
  annex.drawText(toWinAnsi("Lieu / Artiste"), { x: am + 6, y: ay - 14, size: 8.5, font: fontBold, color: rgb(1, 1, 1) });
  cols.forEach((c, idx) => {
    const label = `${c.city_ref || ""} ${c.label}`.trim().slice(0, 10);
    annex.drawText(toWinAnsi(label), {
      x: am + colVenueW + idx * colQtyW + 4,
      y: ay - 14,
      size: 7.5,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
  });
  annex.drawText(toWinAnsi("Référent réception / restitution"), {
    x: colRefX,
    y: ay - 14,
    size: 8.5,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  ay -= 24;

  for (const pt of pointsToRender) {
    if (ay < 60) break;
    annex.drawRectangle({ x: am, y: ay - 16, width: aw - am * 2, height: 17, color: lightBg });
    annex.drawText(toWinAnsi(pt.deliveryPoint.toUpperCase()), {
      x: am + 6,
      y: ay - 11,
      size: 8.5,
      font: fontBold,
      color: nantesBlue,
    });
    cols.forEach((c, idx) => {
      const t = pt.totals[c.code] || 0;
      annex.drawText(t > 0 ? String(t) : "-", {
        x: am + colVenueW + idx * colQtyW + 14,
        y: ay - 11,
        size: 8.5,
        font: fontBold,
        color: navy,
      });
    });
    ay -= 18;

    for (const v of pt.venues) {
      if (v.rows.length === 0 || ay < 50) continue;
      // Ligne lieu
      annex.drawText(toWinAnsi(v.venueName).slice(0, 34), {
        x: am + 6,
        y: ay - 10,
        size: 8.5,
        font: fontBold,
        color: navy,
      });
      cols.forEach((c, idx) => {
        const sub = v.subtotals[c.code] || 0;
        annex.drawText(sub > 0 ? String(sub) : "", {
          x: am + colVenueW + idx * colQtyW + 14,
          y: ay - 10,
          size: 8.5,
          font: fontBold,
          color: navy,
        });
      });
      const refText = [v.referentName, v.referentEmail].filter(Boolean).join(" / ");
      annex.drawText(toWinAnsi(refText).slice(0, 40), {
        x: colRefX,
        y: ay - 10,
        size: 7.5,
        font,
        color: slate,
      });
      ay -= 14;

      for (const row of v.rows) {
        if (ay < 45) break;
        const prefix = row.kind === "collective" ? "[Orga] " : "  - ";
        annex.drawText(toWinAnsi(`${prefix}${row.label}`).slice(0, 36), {
          x: am + 10,
          y: ay - 9,
          size: 7.5,
          font,
          color: slate,
        });
        cols.forEach((c, idx) => {
          const q = row.items[c.code] || 0;
          if (q > 0) {
            annex.drawText(String(q), {
              x: am + colVenueW + idx * colQtyW + 14,
              y: ay - 9,
              size: 7.5,
              font,
              color: slate,
            });
          }
        });
        ay -= 12;
      }
      ay -= 4;
    }
  }

  return pdfDoc.save();
}
