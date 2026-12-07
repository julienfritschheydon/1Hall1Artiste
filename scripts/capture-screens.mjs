#!/usr/bin/env node
// Captures des écrans pour la revue sur preuves (lot 6, docs/GARDE-FOUS-AGENTS.md).
//
// Ouvre chaque écran de la liste ci-dessous, dans deux largeurs (mobile 320 px et
// bureau), et enregistre une capture PNG plus un index JSON.
// Échoue (code 1) si un écran ne se charge pas ou lève une erreur JavaScript
// non prévue : un écran sauté ne doit pas passer pour une réussite.
//
// Usage : node scripts/capture-screens.mjs [baseUrl] [dossierSortie]
//   baseUrl par défaut : http://localhost:4173
//   dossierSortie par défaut : captures

import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = process.argv[2] ?? "http://localhost:4173";
const OUT = process.argv[3] ?? "captures";

// L'application utilise HashRouter : les écrans sont sous /#/...
const SCREENS = [
  { name: "reservations", hash: "/reservations" },
  { name: "reservations-gdpr", hash: "/reservations/gdpr" },
  { name: "guide", hash: "/guide" },
  { name: "saved", hash: "/saved" },
  { name: "map", hash: "/map" },
];

const VIEWPORTS = [
  { name: "mobile-320", width: 320, height: 640 },
  { name: "desktop", width: 1280, height: 800 },
];

// Données factices pour l'API des visites (fonction serverless Vercel, absente de
// `vite preview`). Sans elles, /reservations reste sur « Chargement des visites… ».
// Les captures montrent donc des visites de démonstration, jamais de vraies données.
function fixtureTours() {
  const in30Days = new Date(Date.now() + 30 * 864e5);
  // Heure fixée explicitement (et non ajoutée à l'heure courante).
  const at = (d, h) => {
    const x = new Date(d);
    x.setHours(h, 0, 0, 0);
    return x.toISOString();
  };
  return [
    {
      id: "demo-1", guideId: "all-guides", title: "Visite de démonstration A",
      description: "Visite fictive pour la capture d'écran.",
      date: at(in30Days, 10), durationMinutes: 60, startLocationX: 50, startLocationY: 50,
      startLocationName: "Lieu de démonstration", capacity: 12, overbookingSeats: 0, labels: ["démo"],
    },
    {
      id: "demo-2", guideId: "all-guides", title: "Visite de démonstration B",
      description: "Visite fictive pour la capture d'écran.",
      date: at(in30Days, 15), durationMinutes: 60, startLocationX: 60, startLocationY: 40,
      startLocationName: "Lieu de démonstration", capacity: 12, overbookingSeats: 0, labels: ["démo"],
    },
  ];
}

// Erreurs connues et sans effet sur l'affichage (scripts tiers, réseau hors ligne).
const IGNORED_ERRORS = [/Failed to load resource/, /net::ERR_/, /Script error\./, /firebase/i];

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true });
const index = [];
let failures = 0;

for (const screen of SCREENS) {
  for (const vp of VIEWPORTS) {
    const file = `${screen.name}--${vp.name}.png`;
    const entry = { screen: screen.name, viewport: vp.name, file, status: "ok", errors: [] };
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 2,
      locale: "fr-FR",
      serviceWorkers: "block",
    });
    // Le splash d'accueil (première visite, ~2,3 s) masquerait l'écran réel :
    // on marque la visite comme déjà vue, comme le fait l'application.
    await context.addInitScript(() => localStorage.setItem("hasSeenSplash", "true"));
    await context.route("**/api/visit-tours", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(fixtureTours()) }),
    );
    const page = await context.newPage();
    page.on("pageerror", (err) => {
      if (!IGNORED_ERRORS.some((re) => re.test(err.message))) entry.errors.push(err.message);
    });
    page.on("console", (msg) => {
      if (msg.type() === "error" && !IGNORED_ERRORS.some((re) => re.test(msg.text()))) {
        entry.errors.push(msg.text());
      }
    });
    try {
      await page.goto(`${BASE}/#${screen.hash}`, { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(800);
      await page.screenshot({ path: join(OUT, file), fullPage: false });
    } catch (err) {
      entry.status = "echec";
      entry.errors.push(String(err.message ?? err).split("\n")[0]);
    }
    if (entry.status === "ok" && entry.errors.length > 0) entry.status = "erreur-js";
    if (entry.status !== "ok") failures++;
    index.push(entry);
    await context.close();
  }
}

await browser.close();
writeFileSync(join(OUT, "index.json"), JSON.stringify(index, null, 2) + "\n");

for (const e of index) {
  const detail = e.errors.length ? ` — ${e.errors[0]}` : "";
  console.log(`${e.status.padEnd(10)} ${e.file}${detail}`);
}

if (failures > 0) {
  console.error(`captures : ${failures} écran(s) en échec sur ${index.length}.`);
  process.exit(1);
}
console.log(`captures : ${index.length} captures OK dans ${OUT}/`);
