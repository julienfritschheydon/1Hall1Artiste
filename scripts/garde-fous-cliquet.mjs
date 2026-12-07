#!/usr/bin/env node
// Cliquet des garde-fous (voir docs/GARDE-FOUS-AGENTS.md, lots 1 et 4).
//
// Compte, par fichier :
//   - les `any` signalés par ESLint (no-explicit-any) ;
//   - les directives `eslint-disable` présentes dans le code ;
//   - les `setTimeout` de src/ hors tests et hors src/debug (lot 4).
// Échoue si une PR AUGMENTE un compteur pour un fichier. Les baisses sont acceptées.
// Les fichiers listés dans scripts/garde-fous-exceptions.json ne comptent pas
// pour `setTimeout` : chaque exception porte sa raison écrite.
//
// Usage :
//   node scripts/garde-fous-cliquet.mjs            # vérifie contre la baseline
//   node scripts/garde-fous-cliquet.mjs --update   # réécrit la baseline (à relire en PR)

import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const BASELINE_PATH = join(ROOT, "scripts", "garde-fous-baseline.json");
const EXCEPTIONS_PATH = join(ROOT, "scripts", "garde-fous-exceptions.json");
const ANY_RULE = "@typescript-eslint/no-explicit-any";
const SCAN_DIRS = ["src", "api"];
const EXTS = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const SKIP_DIRS = new Set(["node_modules", "dist", ".git"]);
const TEST_FILE = /\.test\.(ts|tsx|js|jsx)$|[\\/]src[\\/]test[\\/]/;
const DEBUG_DIR = /[\\/]src[\\/]debug[\\/]/;

function toKey(absPath) {
  return relative(ROOT, absPath).split(sep).join("/");
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      yield* walk(full);
    } else if (EXTS.test(name)) {
      yield full;
    }
  }
}

function allSourceFiles() {
  const files = [];
  for (const d of SCAN_DIRS) {
    const full = join(ROOT, d);
    if (existsSync(full)) files.push(...walk(full));
  }
  return files;
}

function countAnyWarnings() {
  const res = spawnSync("npx", ["eslint", ".", "-f", "json"], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    shell: process.platform === "win32",
  });
  // ESLint sort en code 1 s'il y a des erreurs : information, pas un échec ici.
  // Une sortie illisible, en revanche, doit faire échouer le cliquet.
  let report;
  try {
    report = JSON.parse(res.stdout);
  } catch {
    console.error("cliquet : sortie ESLint illisible, impossible de compter.");
    console.error(res.stderr || res.stdout);
    process.exit(2);
  }
  const counts = {};
  for (const file of report) {
    const n = file.messages.filter((m) => m.ruleId === ANY_RULE).length;
    if (n > 0) counts[toKey(file.filePath)] = n;
  }
  return counts;
}

function countDirectives() {
  const counts = {};
  for (const full of allSourceFiles()) {
    const lines = readFileSync(full, "utf8").split("\n");
    const n = lines.filter((l) => /eslint-disable/.test(l)).length;
    if (n > 0) counts[toKey(full)] = n;
  }
  return counts;
}

function countSetTimeouts() {
  const exceptions = existsSync(EXCEPTIONS_PATH)
    ? JSON.parse(readFileSync(EXCEPTIONS_PATH, "utf8")).setTimeout ?? {}
    : {};
  const counts = {};
  for (const full of allSourceFiles()) {
    const key = toKey(full);
    if (!key.startsWith("src/")) continue;
    if (TEST_FILE.test(full) || DEBUG_DIR.test(full)) continue;
    if (key in exceptions) continue;
    const n = (readFileSync(full, "utf8").match(/\bsetTimeout\s*\(/g) ?? []).length;
    if (n > 0) counts[key] = n;
  }
  return counts;
}

// Lot 7 : un composant, une page, un hook ou un contexte n'appelle pas `fetch()`
// directement : il passe par `apiFetch` (src/lib/apiClient.ts). Les appels existants
// sont comptés fichier par fichier, et ce compteur ne peut que baisser.
const DIRECT_FETCH_DIRS = /[\\/]src[\\/](components|pages|hooks|contexts)[\\/]/;

function countDirectFetch() {
  const counts = {};
  for (const full of allSourceFiles()) {
    const key = toKey(full);
    if (!key.startsWith("src/")) continue;
    if (TEST_FILE.test(full) || !DIRECT_FETCH_DIRS.test(full)) continue;
    const n = (readFileSync(full, "utf8").match(/\bfetch\s*\(/g) ?? []).length;
    if (n > 0) counts[key] = n;
  }
  return counts;
}

function current() {
  return {
    "no-explicit-any": countAnyWarnings(),
    "eslint-disable": countDirectives(),
    setTimeout: countSetTimeouts(),
    "fetch-direct": countDirectFetch(),
  };
}

const update = process.argv.includes("--update");
const now = current();

if (update) {
  writeFileSync(BASELINE_PATH, JSON.stringify(now, null, 2) + "\n");
  console.log(`cliquet : baseline écrite dans ${toKey(BASELINE_PATH)}`);
  process.exit(0);
}

if (!existsSync(BASELINE_PATH)) {
  console.error("cliquet : baseline absente. Lancer avec --update puis relire le fichier.");
  process.exit(2);
}

const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8"));
const violations = [];

for (const [rule, byFile] of Object.entries(now)) {
  const base = baseline[rule] ?? {};
  for (const [file, n] of Object.entries(byFile)) {
    const allowed = base[file] ?? 0;
    if (n > allowed) violations.push({ rule, file, n, allowed });
  }
}

const totals = (obj) => Object.values(obj ?? {}).reduce((a, b) => a + b, 0);
const summary = Object.keys(now)
  .map((r) => `${r} ${totals(now[r])} (baseline ${totals(baseline[r])})`)
  .join(", ");
console.log(`cliquet : ${summary}`);

if (violations.length === 0) {
  console.log("cliquet : aucune augmentation. OK.");
  process.exit(0);
}

console.error("cliquet : des compteurs ont augmenté dans cette PR :");
for (const v of violations) {
  console.error(`  - [${v.rule}] ${v.file} : ${v.n} (autorisé : ${v.allowed})`);
}
console.error("");
console.error("Pour `no-explicit-any` : typer précisément (unknown + garde, ou type de domaine).");
console.error("Pour `eslint-disable` : ne pas ajouter de désactivation ; corriger la cause.");
console.error("Pour `setTimeout` : préférer un effet piloté par l'état, ou une exception motivée");
console.error("  dans scripts/garde-fous-exceptions.json (raison écrite, validée par la personne responsable).");
console.error("Si la baisse est réelle, la baseline se réécrit avec --update (diff relu en PR).");
process.exit(1);
