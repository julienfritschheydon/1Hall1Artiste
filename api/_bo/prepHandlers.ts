// Phase 5 (L5.1–L5.2) — Préparer l'installation (J-30), récap J-7 & feuille de hall imprimable.
// 100 % basé sur des règles déterministes (sans IA) : utilise venue_facts + equipment_requests.

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { clientIp } from "../_admin.js";
import { writeAuditLog } from "./audit.js";
import { resolveAuthContext } from "./auth.js";
import { getSupabaseAdmin } from "./db.js";
import { getActiveEditionForEquipment, loadEquipmentSnapshotData } from "./equipmentHandlers.js";
import { requireArtistProfileAccess, requireAuth, requireRole } from "./permissions.js";
import { BoHttpError } from "./types.js";

export interface VenueFactInput {
  id: string;
  category: string;
  label: string;
  details: string;
  requires_electricity: boolean;
  sort_order: number;
}

export interface GeneratedChecklistDraft {
  venue_fact_id: string | null;
  label: string;
  details: string;
  sort_order: number;
}

/**
 * Règles déterministes de génération de la checklist J-30 d'un artiste.
 * - Exclut les contraintes marquées `requires_electricity = true` si l'artiste n'a pas demandé d'électricité.
 * - Ajoute les rappels pratiques liés au matériel accordé ou au stockage de nuit.
 */
export function buildChecklistFromFacts(
  facts: VenueFactInput[],
  options: {
    needsElectricity: boolean;
    nightStorageNeeded: boolean;
    grantedItems: Record<string, number>;
  }
): GeneratedChecklistDraft[] {
  const sorted = [...facts].sort((a, b) => a.sort_order - b.sort_order);
  const items: GeneratedChecklistDraft[] = [];
  let order = 1;
  let hasNightFact = false;

  for (const fact of sorted) {
    if (fact.requires_electricity && !options.needsElectricity) {
      continue;
    }
    if (fact.category === "night") hasNightFact = true;
    items.push({
      venue_fact_id: fact.id,
      label: fact.label,
      details: fact.details,
      sort_order: order++,
    });
  }

  const hasEquipment = Object.values(options.grantedItems || {}).some((q) => Number(q) > 0);
  if (hasEquipment) {
    const hasGrilles = Number(options.grantedItems?.grille || 0) > 0;
    items.push({
      venue_fact_id: null,
      label: hasGrilles
        ? "Prévoir crochets S, fil ou pinces pour vos grilles"
        : "Prévoir nappe ou accessoires pour le mobilier prêté",
      details: "La Ville prête le mobilier nu, sans accessoires d'accrochage.",
      sort_order: order++,
    });
  }

  if (options.nightStorageNeeded && !hasNightFact) {
    items.push({
      venue_fact_id: null,
      label: "Organiser le rangement du samedi soir",
      details: "Vérifiez avec le référent du hall si un stockage sécurisé est disponible sur place.",
      sort_order: order++,
    });
  }

  return items;
}

export async function handleOrgaPrepOverview(req: VercelRequest, res: VercelResponse) {
  requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEditionForEquipment();
  const snap = await loadEquipmentSnapshotData(String(edition.id));
  const db = getSupabaseAdmin();

  const appIds = snap.retainedApps.map((a) => String(a.id));
  const venueIds = snap.venues.map((v) => v.id);

  const [{ data: facts }, { data: placements }, { data: checklists }, { data: profiles }, { data: appsFull }] =
    await Promise.all([
      venueIds.length > 0
        ? db.from("venue_facts").select("*").in("venue_id", venueIds).order("sort_order", { ascending: true })
        : Promise.resolve({ data: [] }),
      appIds.length > 0
        ? db.from("placements").select("application_id, venue_id, venue_zone_id").in("application_id", appIds)
        : Promise.resolve({ data: [] }),
      appIds.length > 0
        ? db.from("checklist_items").select("*").in("application_id", appIds).order("sort_order", { ascending: true })
        : Promise.resolve({ data: [] }),
      snap.retainedApps.length > 0
        ? db
            .from("artist_profiles")
            .select("id, display_name, discipline")
            .in(
              "id",
              Array.from(new Set(snap.retainedApps.map((a) => String(a.artist_profile_id))))
            )
        : Promise.resolve({ data: [] }),
      appIds.length > 0
        ? db.from("applications").select("id, artist_profile_id, night_storage_needed").in("id", appIds)
        : Promise.resolve({ data: [] }),
    ]);

  const profMap = new Map(
    (profiles ?? []).map((p) => [
      String(p.id),
      { name: String(p.display_name), discipline: String(p.discipline || "") },
    ])
  );
  const reqByApp = new Map(snap.requests.map((r) => [r.application_id, r]));
  const appMetaMap = new Map((appsFull ?? []).map((a) => [String(a.id), a]));

  const venuesPayload = snap.venues.map((v) => {
    const vFacts = (facts ?? []).filter((f) => String(f.venue_id) === v.id);
    const vPlacements = (placements ?? []).filter((p) => String(p.venue_id) === v.id);
    const artists = vPlacements.map((p) => {
      const appId = String(p.application_id);
      const appMeta = appMetaMap.get(appId);
      const prof = appMeta ? profMap.get(String(appMeta.artist_profile_id)) : undefined;
      const eqReq = reqByApp.get(appId);
      const items = (checklists ?? []).filter((c) => String(c.application_id) === appId);
      const checkedCount = items.filter((c) => Boolean(c.checked)).length;
      const reviewed = items.length > 0 && items.every((c) => Boolean(c.orga_reviewed));
      return {
        applicationId: appId,
        artistName: prof?.name || "Artiste",
        discipline: prof?.discipline || "",
        needsElectricity: Boolean(eqReq?.needs_electricity),
        nightStorageNeeded: Boolean(appMeta?.night_storage_needed),
        items,
        checkedCount,
        totalCount: items.length,
        reviewed,
      };
    });

    return {
      id: v.id,
      name: v.name,
      address: v.address,
      referentName: v.referentName,
      factsCount: vFacts.length,
      artists,
    };
  });

  return res.status(200).json({
    edition: {
      id: String(edition.id),
      year: Number(edition.year),
      label: String(edition.label),
      prep_j30_at: edition.prep_j30_at || null,
      festival_day1_date: edition.festival_day1_date || null,
      festival_day2_date: edition.festival_day2_date || null,
    },
    venues: venuesPayload,
  });
}

export async function handleOrgaPrepGenerate(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEditionForEquipment();
  const body = (req.body || {}) as Record<string, unknown>;
  const venueIdFilter = body.venueId ? String(body.venueId).trim() : null;
  const markReviewed = Boolean(body.markReviewed);

  const db = getSupabaseAdmin();
  const { data: apps } = await db
    .from("applications")
    .select("id, submitted_by_person_id, night_storage_needed")
    .eq("edition_id", edition.id)
    .eq("status", "retained");

  const retainedApps = apps ?? [];
  const appIds = retainedApps.map((a) => String(a.id));
  if (appIds.length === 0) {
    return res.status(200).json({ ok: true, generatedCount: 0, reviewedCount: 0 });
  }

  let plQuery = db.from("placements").select("application_id, venue_id").in("application_id", appIds);
  if (venueIdFilter) plQuery = plQuery.eq("venue_id", venueIdFilter);
  const { data: placements } = await plQuery;

  const targetPlacements = placements ?? [];
  const targetAppIds = targetPlacements.map((p) => String(p.application_id));
  const targetVenueIds = Array.from(new Set(targetPlacements.map((p) => String(p.venue_id))));

  const [{ data: facts }, { data: eqReqs }, { data: existingItems }, { data: prepStep }] = await Promise.all([
    targetVenueIds.length > 0
      ? db.from("venue_facts").select("*").in("venue_id", targetVenueIds)
      : Promise.resolve({ data: [] }),
    targetAppIds.length > 0
      ? db.from("equipment_requests").select("*").in("application_id", targetAppIds)
      : Promise.resolve({ data: [] }),
    targetAppIds.length > 0
      ? db.from("checklist_items").select("*").in("application_id", targetAppIds)
      : Promise.resolve({ data: [] }),
    db.from("workflow_steps").select("id").eq("edition_id", edition.id).eq("code", "prep_j30").maybeSingle(),
  ]);

  const appMap = new Map(retainedApps.map((a) => [String(a.id), a]));
  const eqMap = new Map((eqReqs ?? []).map((r) => [String(r.application_id), r]));
  let generatedCount = 0;
  let reviewedCount = 0;

  for (const pl of targetPlacements) {
    const appId = String(pl.application_id);
    const vid = String(pl.venue_id);
    const existing = (existingItems ?? []).filter((i) => String(i.application_id) === appId);
    const app = appMap.get(appId);
    const eq = eqMap.get(appId);

    if (existing.length === 0) {
      const vFacts = (facts ?? []).filter((f) => String(f.venue_id) === vid) as VenueFactInput[];
      const granted =
        eq && eq.mode !== "none"
          ? ((eq.granted_items ?? eq.requested_items ?? {}) as Record<string, number>)
          : {};
      const draft = buildChecklistFromFacts(vFacts, {
        needsElectricity: Boolean(eq?.needs_electricity),
        nightStorageNeeded: Boolean(app?.night_storage_needed),
        grantedItems: granted,
      });

      if (draft.length > 0) {
        const rows = draft.map((d) => ({
          application_id: appId,
          venue_fact_id: d.venue_fact_id,
          label: d.label,
          details: d.details,
          orga_reviewed: markReviewed,
          sort_order: d.sort_order,
        }));
        await db.from("checklist_items").insert(rows);
        generatedCount += rows.length;
      }
    } else if (markReviewed) {
      await db
        .from("checklist_items")
        .update({ orga_reviewed: true })
        .eq("application_id", appId);
    }

    if (markReviewed) {
      reviewedCount += 1;
      // Créer/activer la tâche `prep_j30` pour l'artiste
      if (prepStep && app?.submitted_by_person_id) {
        await db.from("tasks").upsert(
          {
            workflow_step_id: prepStep.id,
            edition_id: edition.id,
            person_id: app.submitted_by_person_id,
            application_id: appId,
            venue_id: vid,
            status: "todo",
            due_at: edition.festival_day1_date ? `${edition.festival_day1_date}T08:00:00+02:00` : null,
          },
          { onConflict: "workflow_step_id,person_id,application_id,venue_id" }
        );
      }
    }
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: markReviewed ? "orga.prep_checklists_published" : "orga.prep_checklists_generated",
    entityType: "editions",
    entityId: String(edition.id),
    payload: { venueIdFilter, generatedCount, reviewedCount },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, generatedCount, reviewedCount });
}

export async function handleOrgaPrepItemSave(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const body = (req.body || {}) as Record<string, unknown>;
  const id = body.id ? String(body.id).trim() : null;
  const applicationId = String(body.applicationId || "").trim();
  const label = String(body.label || "").trim().slice(0, 160);
  const details = String(body.details || "").trim().slice(0, 500);

  if (!label || (!id && !applicationId)) {
    throw new BoHttpError(400, "Libellé et candidature requis.", "MISSING_FIELDS");
  }

  const db = getSupabaseAdmin();
  let saved: Record<string, unknown>;
  if (id) {
    const { data, error } = await db
      .from("checklist_items")
      .update({ label, details })
      .eq("id", id)
      .select("*")
      .single();
    if (error || !data) throw new BoHttpError(500, "Mise à jour impossible.", "PREP_UPDATE_FAILED");
    saved = data;
  } else {
    const { data, error } = await db
      .from("checklist_items")
      .insert({
        application_id: applicationId,
        label,
        details,
        orga_reviewed: true,
        sort_order: 50,
      })
      .select("*")
      .single();
    if (error || !data) throw new BoHttpError(500, "Ajout impossible.", "PREP_INSERT_FAILED");
    saved = data;
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: id ? "orga.prep_item_updated" : "orga.prep_item_added",
    entityType: "checklist_items",
    entityId: String(saved.id),
    payload: { label },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, item: saved });
}

export async function handleOrgaPrepItemDelete(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const body = (req.body || {}) as Record<string, unknown>;
  const id = String(body.id || "").trim();
  if (!id) throw new BoHttpError(400, "id requis.", "MISSING_ID");

  const db = getSupabaseAdmin();
  const { error } = await db.from("checklist_items").delete().eq("id", id);
  if (error) throw new BoHttpError(500, "Suppression impossible.", "PREP_DELETE_FAILED");

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "orga.prep_item_deleted",
    entityType: "checklist_items",
    entityId: id,
    payload: {},
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true });
}

export async function handleArtistPrepGet(req: VercelRequest, res: VercelResponse) {
  const ctx = requireAuth(await resolveAuthContext(req));
  const profileId =
    String(Array.isArray(req.query.profileId) ? req.query.profileId[0] : req.query.profileId || "").trim() ||
    ctx.artistProfileIds[0] ||
    "";
  if (!profileId) throw new BoHttpError(404, "Aucune fiche artiste.", "NO_PROFILE");
  requireArtistProfileAccess(ctx, profileId);

  const edition = await getActiveEditionForEquipment();
  const db = getSupabaseAdmin();

  const { data: app } = await db
    .from("applications")
    .select("id, status, days_mode, night_storage_needed")
    .eq("edition_id", edition.id)
    .eq("artist_profile_id", profileId)
    .maybeSingle();

  if (!app) {
    return res.status(200).json({
      edition,
      applicationId: null,
      venue: null,
      referent: null,
      neighbors: [],
      items: [],
      equipmentSummary: [],
    });
  }

  const [{ data: placement }, { data: existingItems }, { data: eqReq }, { data: catalog }] = await Promise.all([
    db.from("placements").select("venue_id, venue_zone_id").eq("application_id", app.id).maybeSingle(),
    db.from("checklist_items").select("*").eq("application_id", app.id).order("sort_order", { ascending: true }),
    db.from("equipment_requests").select("*").eq("application_id", app.id).maybeSingle(),
    db.from("equipment_items").select("code, label").eq("active", true),
  ]);

  let venue: { id: string; name: string; address: string; zoneName: string } | null = null;
  let referent: { fullName: string; phone: string; email: string } | null = null;
  let neighbors: string[] = [];
  let items = existingItems ?? [];

  if (placement?.venue_id) {
    const [{ data: v }, { data: zone }, { data: facts }, { data: peers }] = await Promise.all([
      db.from("venues").select("id, name, address, referent_person_id").eq("id", placement.venue_id).maybeSingle(),
      placement.venue_zone_id
        ? db.from("venue_zones").select("name").eq("id", placement.venue_zone_id).maybeSingle()
        : Promise.resolve({ data: null }),
      db.from("venue_facts").select("*").eq("venue_id", placement.venue_id).order("sort_order", { ascending: true }),
      db.from("placements").select("application_id").eq("venue_id", placement.venue_id).neq("application_id", app.id),
    ]);

    if (v) {
      venue = {
        id: String(v.id),
        name: String(v.name),
        address: String(v.address || ""),
        zoneName: zone?.name ? String(zone.name) : "",
      };
      if (v.referent_person_id) {
        const { data: ref } = await db
          .from("people")
          .select("full_name, phone, email")
          .eq("id", v.referent_person_id)
          .maybeSingle();
        if (ref) {
          referent = {
            fullName: String(ref.full_name || ""),
            phone: String(ref.phone || ""),
            email: String(ref.email || ""),
          };
        }
      }
    }

    // Si la checklist n'a pas encore été générée par l'orga, la générer à la volée pour l'artiste
    if (items.length === 0 && (facts ?? []).length > 0) {
      const granted =
        eqReq && eqReq.mode !== "none"
          ? ((eqReq.granted_items ?? eqReq.requested_items ?? {}) as Record<string, number>)
          : {};
      const draft = buildChecklistFromFacts((facts ?? []) as VenueFactInput[], {
        needsElectricity: Boolean(eqReq?.needs_electricity),
        nightStorageNeeded: Boolean(app.night_storage_needed),
        grantedItems: granted,
      });
      if (draft.length > 0) {
        const { data: inserted } = await db
          .from("checklist_items")
          .insert(
            draft.map((d) => ({
              application_id: app.id,
              venue_fact_id: d.venue_fact_id,
              label: d.label,
              details: d.details,
              sort_order: d.sort_order,
            }))
          )
          .select("*");
        items = inserted ?? [];
      }
    }

    const peerAppIds = (peers ?? []).map((p) => String(p.application_id));
    if (peerAppIds.length > 0) {
      const { data: peerApps } = await db
        .from("applications")
        .select("artist_profile_id")
        .in("id", peerAppIds);
      const peerProfIds = (peerApps ?? []).map((a) => String(a.artist_profile_id));
      if (peerProfIds.length > 0) {
        const { data: peerProfs } = await db
          .from("artist_profiles")
          .select("display_name")
          .in("id", peerProfIds);
        neighbors = (peerProfs ?? []).map((p) => String(p.display_name));
      }
    }
  }

  const catMap = new Map((catalog ?? []).map((c) => [String(c.code), String(c.label)]));
  const granted =
    eqReq && eqReq.mode !== "none"
      ? ((eqReq.granted_items ?? eqReq.requested_items ?? {}) as Record<string, number>)
      : {};
  const equipmentSummary = Object.entries(granted)
    .filter(([, q]) => Number(q) > 0)
    .map(([code, qty]) => `${qty} × ${catMap.get(code) || code}`);

  return res.status(200).json({
    edition: {
      id: String(edition.id),
      year: Number(edition.year),
      label: String(edition.label),
      festival_day1_date: edition.festival_day1_date || null,
      festival_day2_date: edition.festival_day2_date || null,
    },
    applicationId: String(app.id),
    daysMode: String(app.days_mode || "both"),
    venue,
    referent,
    neighbors,
    items,
    equipmentSummary,
  });
}

export async function handleArtistPrepToggle(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireAuth(await resolveAuthContext(req));
  const body = (req.body || {}) as Record<string, unknown>;
  const itemId = String(body.itemId || "").trim();
  const checked = Boolean(body.checked);
  if (!itemId) throw new BoHttpError(400, "itemId requis.", "MISSING_ITEM_ID");

  const db = getSupabaseAdmin();
  const { data: item } = await db
    .from("checklist_items")
    .select("id, application_id")
    .eq("id", itemId)
    .maybeSingle();
  if (!item) throw new BoHttpError(404, "Point introuvable.", "ITEM_NOT_FOUND");

  const { data: app } = await db
    .from("applications")
    .select("id, edition_id, artist_profile_id")
    .eq("id", item.application_id)
    .maybeSingle();
  if (!app) throw new BoHttpError(404, "Candidature introuvable.", "APP_NOT_FOUND");
  requireArtistProfileAccess(ctx, String(app.artist_profile_id));

  const nowIso = new Date().toISOString();
  const { data: updated, error } = await db
    .from("checklist_items")
    .update({ checked, checked_at: checked ? nowIso : null })
    .eq("id", itemId)
    .select("*")
    .single();
  if (error || !updated) throw new BoHttpError(500, "Mise à jour impossible.", "TOGGLE_FAILED");

  // Mettre à jour le statut de la tâche `prep_j30` si tous les points sont cochés
  const { data: allItems } = await db
    .from("checklist_items")
    .select("checked")
    .eq("application_id", app.id);
  const allDone = (allItems ?? []).length > 0 && (allItems ?? []).every((i) => Boolean(i.checked));

  const { data: step } = await db
    .from("workflow_steps")
    .select("id")
    .eq("edition_id", app.edition_id)
    .eq("code", "prep_j30")
    .maybeSingle();
  if (step) {
    await db
      .from("tasks")
      .update({
        status: allDone ? "done" : "todo",
        completed_at: allDone ? nowIso : null,
      })
      .eq("workflow_step_id", step.id)
      .eq("application_id", app.id);
  }

  return res.status(200).json({ ok: true, item: updated, allDone });
}

export async function handleHallSheetGet(req: VercelRequest, res: VercelResponse) {
  const ctx = requireAuth(await resolveAuthContext(req));
  const isOrga = ctx.person.roles.includes("orga");
  const isReferent = ctx.person.roles.includes("referent");
  if (!isOrga && !isReferent) {
    throw new BoHttpError(403, "Accès réservé à l'équipe orga ou aux référents.", "FORBIDDEN");
  }

  const venueId = String(Array.isArray(req.query.venueId) ? req.query.venueId[0] : req.query.venueId || "").trim();
  if (!venueId) throw new BoHttpError(400, "venueId requis.", "MISSING_VENUE_ID");

  const edition = await getActiveEditionForEquipment();
  const snap = await loadEquipmentSnapshotData(String(edition.id));
  const db = getSupabaseAdmin();

  const { data: venue } = await db.from("venues").select("*").eq("id", venueId).maybeSingle();
  if (!venue) throw new BoHttpError(404, "Lieu introuvable.", "VENUE_NOT_FOUND");
  if (!isOrga && String(venue.referent_person_id || "") !== ctx.person.id) {
    throw new BoHttpError(403, "Vous n'êtes pas référent de ce lieu.", "NOT_VENUE_REFERENT");
  }

  const [{ data: facts }, { data: placements }, { data: zones }, { data: referent }] = await Promise.all([
    db.from("venue_facts").select("*").eq("venue_id", venueId).order("sort_order", { ascending: true }),
    db.from("placements").select("application_id, venue_zone_id, status").eq("venue_id", venueId),
    db.from("venue_zones").select("id, name").eq("venue_id", venueId),
    venue.referent_person_id
      ? db.from("people").select("full_name, phone, email").eq("id", venue.referent_person_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const zoneMap = new Map((zones ?? []).map((z) => [String(z.id), String(z.name)]));
  const appIds = (placements ?? []).map((p) => String(p.application_id));
  const [{ data: apps }, { data: checklists }] = await Promise.all([
    appIds.length > 0
      ? db.from("applications").select("id, artist_profile_id, days_mode, contact_phone").in("id", appIds)
      : Promise.resolve({ data: [] }),
    appIds.length > 0
      ? db.from("checklist_items").select("application_id, checked").in("application_id", appIds)
      : Promise.resolve({ data: [] }),
  ]);

  const profIds = Array.from(new Set((apps ?? []).map((a) => String(a.artist_profile_id))));
  const { data: profiles } =
    profIds.length > 0
      ? await db.from("artist_profiles").select("id, display_name, discipline").in("id", profIds)
      : { data: [] };

  const profMap = new Map((profiles ?? []).map((p) => [String(p.id), p]));
  const appMap = new Map((apps ?? []).map((a) => [String(a.id), a]));
  const reqByApp = new Map(snap.requests.map((r) => [r.application_id, r]));
  const catMap = new Map(snap.catalog.map((c) => [c.code, c.label]));

  const artists = (placements ?? []).map((p) => {
    const appId = String(p.application_id);
    const app = appMap.get(appId);
    const prof = app ? profMap.get(String(app.artist_profile_id)) : undefined;
    const eq = reqByApp.get(appId);
    const granted = eq && eq.mode !== "none" ? eq.granted_items ?? eq.requested_items : {};
    const cl = (checklists ?? []).filter((c) => String(c.application_id) === appId);
    return {
      applicationId: appId,
      artistName: prof ? String(prof.display_name) : "Artiste",
      discipline: prof ? String(prof.discipline || "") : "",
      zoneName: p.venue_zone_id ? zoneMap.get(String(p.venue_zone_id)) || "" : "",
      daysMode: app ? String(app.days_mode) : "both",
      phone: app ? String(app.contact_phone || "") : "",
      equipment: Object.entries(granted || {})
        .filter(([, q]) => Number(q) > 0)
        .map(([code, qty]) => `${qty} × ${catMap.get(code) || code}`),
      checklistDone: cl.filter((c) => Boolean(c.checked)).length,
      checklistTotal: cl.length,
    };
  });

  const collective = snap.venueAllocations
    .filter((a) => a.venueId === venueId)
    .map((a) => ({
      label: a.label,
      equipment: Object.entries(a.items)
        .filter(([, q]) => Number(q) > 0)
        .map(([code, qty]) => `${qty} × ${catMap.get(code) || code}`),
    }));

  return res.status(200).json({
    edition: {
      year: Number(edition.year),
      label: String(edition.label),
      delivery_date: edition.delivery_date || null,
      festival_day1_date: edition.festival_day1_date || null,
      festival_day2_date: edition.festival_day2_date || null,
    },
    venue: {
      id: String(venue.id),
      name: String(venue.name),
      address: String(venue.address || ""),
      deliveryPoint: String((venue as Record<string, unknown>).delivery_point || "Point 2"),
      notes: String(venue.notes || ""),
    },
    referent: referent
      ? {
          fullName: String(referent.full_name || ""),
          phone: String(referent.phone || ""),
          email: String(referent.email || ""),
        }
      : null,
    facts: (facts ?? []).map((f) => ({
      id: String(f.id),
      category: String(f.category),
      label: String(f.label),
      details: String(f.details || ""),
      requiresElectricity: Boolean(f.requires_electricity),
    })),
    artists,
    collective,
  });
}
