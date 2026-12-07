#!/usr/bin/env node
// Contrôle de la carte des fonctionnalités (lot 5, docs/CARTE-FONCTIONNALITES.md).
//
// Chaque identifiant cité dans la carte sous la forme `data-testid="..."` doit
// exister dans src/. Échoue si un identifiant a disparu, et si la carte ne cite
// aucun identifiant (garde-fou contre un contrôle qui ne vérifie rien).

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const CARTE = join(ROOT, "docs", "CARTE-FONCTIONNALITES.md");
const SRC = join(ROOT, "src");
const EXTS = /\.(ts|tsx|js|jsx)$/;
const TEST_FILE = /\.test\.(ts|tsx|js|jsx)$|[\\/]src[\\/]test[\\/]/;
const ID_RE = /data-testid="([^"]+)"/g;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) yield* walk(full);
    else if (EXTS.test(name) && !TEST_FILE.test(full)) yield full;
  }
}

const carte = readFileSync(CARTE, "utf8");
const cited = [...new Set([...carte.matchAll(ID_RE)].map((m) => m[1]))];

if (cited.length === 0) {
  console.error("carte : aucun data-testid cité : le contrôle ne vérifie rien. Échec.");
  process.exit(1);
}

const sourceText = [...walk(SRC)].map((f) => ({ text: readFileSync(f, "utf8") }));

const missing = cited.filter((id) => !sourceText.some(({ text }) => text.includes(`data-testid="${id}"`)));

if (missing.length > 0) {
  console.error("carte : identifiants cités mais absents de src/ :");
  for (const id of missing) console.error(`  - ${id}`);
  console.error("Restaurer l'identifiant dans le code, ou mettre la carte à jour.");
  process.exit(1);
}

console.log(`carte : ${cited.length} identifiants cités, tous présents dans src/. OK.`);
