#!/usr/bin/env node
// L1.5 — Import idempotent des fiches artistes, comptes et lieux 2026 vers Supabase.
//
// Usage :
//   node scripts/import-2026.mjs                 (dry-run depuis Google Sheets)
//   node scripts/import-2026.mjs --from-local    (dry-run depuis expos2026_raw.csv & concerts2026_raw.csv)
//   node scripts/import-2026.mjs --apply         (écrit dans Supabase de façon idempotente)

import fs from "node:fs";
import path from "node:path";
import Papa from "papaparse";
import { createClient } from "@supabase/supabase-js";
import {
  SHEETS_2026,
  buildImportPlan2026,
  csvUrl,
  mergeEditions,
} from "./import-2026-lib.mjs";

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

function parseCsvText(text) {
  return Papa.parse(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  }).data;
}

async function fetchCsvText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} sur ${url}`);
  return res.text();
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const apply = args.has("--apply");
  const fromLocal = args.has("--from-local");

  const root = process.cwd();
  loadEnvFile(path.join(root, ".env.local"));
  loadEnvFile(path.join(root, ".env"));

  console.log(`[import-2026] Mode : ${apply ? "APPLY (écriture Supabase)" : "DRY-RUN (lecture seule)"}`);
  console.log(`[import-2026] Source : ${fromLocal ? "fichiers CSV locaux" : "Google Sheets 2026"}`);

  let expoText = "";
  let concertText = "";
  if (fromLocal) {
    const expoPath = path.join(root, "expos2026_raw.csv");
    const concertPath = path.join(root, "concerts2026_raw.csv");
    expoText = fs.existsSync(expoPath) ? fs.readFileSync(expoPath, "utf8") : "";
    concertText = fs.existsSync(concertPath) ? fs.readFileSync(concertPath, "utf8") : "";
  } else {
    [expoText, concertText] = await Promise.all([
      fetchCsvText(csvUrl(SHEETS_2026.expositions.id, SHEETS_2026.expositions.gid)),
      fetchCsvText(csvUrl(SHEETS_2026.concerts.id, SHEETS_2026.concerts.gid)),
    ]);
  }

  const plan = buildImportPlan2026(parseCsvText(expoText), parseCsvText(concertText));
  console.log("[import-2026] Résumé détecté :", JSON.stringify(plan.stats, null, 2));

  if (!apply) {
    console.log("[import-2026] Dry-run terminé. Relancez avec --apply pour écrire dans Supabase.");
    return;
  }

  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error("[import-2026] Erreur : SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY requis.");
    process.exit(1);
  }

  const db = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Lieux publics mappés (public_location_id)
  for (const v of plan.venues) {
    const { error } = await db
      .from("venues")
      .upsert(v, { onConflict: "public_location_id", ignoreDuplicates: true });
    if (error) console.warn(`[import-2026] Lieu ${v.public_location_id}:`, error.message);
  }

  // 2. Comptes people (idempotent, ne touche jamais aux rôles existants d'un orga/référent)
  const personIdByEmail = new Map();
  for (const person of plan.people) {
    const { data: existing } = await db
      .from("people")
      .select("id, full_name, phone")
      .eq("email_normalized", person.email)
      .maybeSingle();

    if (existing) {
      personIdByEmail.set(person.email, existing.id);
      const patch = {};
      if (!existing.full_name && person.full_name) patch.full_name = person.full_name;
      if (!existing.phone && person.phone) patch.phone = person.phone;
      if (Object.keys(patch).length > 0) {
        await db.from("people").update(patch).eq("id", existing.id);
      }
    } else {
      const { data: created, error } = await db
        .from("people")
        .insert({
          email: person.email,
          full_name: person.full_name,
          phone: person.phone,
          roles: ["artist"],
        })
        .select("id")
        .single();
      if (error || !created) {
        console.warn(`[import-2026] Compte ${person.email} ignoré:`, error?.message);
        continue;
      }
      personIdByEmail.set(person.email, created.id);
    }
  }

  // 3. Fiches artist_profiles + liens artist_profile_members
  let importedProfiles = 0;
  for (const prof of plan.profiles) {
    const { data: existing } = await db
      .from("artist_profiles")
      .select("id, past_editions")
      .eq("slug", prof.slug)
      .maybeSingle();

    let profileId = existing?.id ?? null;
    if (existing) {
      const merged = mergeEditions(existing.past_editions, 2026);
      await db.from("artist_profiles").update({ past_editions: merged }).eq("id", existing.id);
    } else {
      const { data: created, error } = await db
        .from("artist_profiles")
        .insert({
          slug: prof.slug,
          display_name: prof.display_name,
          proposition_type: prof.proposition_type,
          discipline: prof.discipline,
          presentation: prof.presentation,
          website: prof.website,
          instagram: prof.instagram,
          facebook: prof.facebook,
          photo_path: prof.photo_path,
          past_editions: prof.past_editions,
        })
        .select("id")
        .single();
      if (error || !created) {
        console.warn(`[import-2026] Fiche ${prof.slug} ignorée:`, error?.message);
        continue;
      }
      profileId = created.id;
    }

    importedProfiles += 1;
    const personId = prof.email ? personIdByEmail.get(prof.email) : null;
    if (profileId && personId) {
      await db
        .from("artist_profile_members")
        .upsert(
          { artist_profile_id: profileId, person_id: personId, is_primary: true },
          { onConflict: "artist_profile_id,person_id", ignoreDuplicates: true }
        );
    }
  }

  console.log(`[import-2026] Terminé : ${personIdByEmail.size} comptes, ${importedProfiles} fiches, ${plan.venues.length} lieux.`);
}

main().catch((err) => {
  console.error("[import-2026] Échec fatal:", err);
  process.exit(1);
});
