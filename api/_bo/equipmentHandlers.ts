// L4.1, L4.2 & L4.3 — Matériel : catalogue modifiable (références Ville de Nantes),
// demande artiste (V4-Materiel), besoins collectifs par lieu (ex. 34 bancs Concerts),
// tableau par point de livraison (Point 1 / Point 2), arbitrage orga et figeage.

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { clientIp } from "../_admin.js";
import { writeAuditLog } from "./audit.js";
import { resolveAuthContext } from "./auth.js";
import { getSupabaseAdmin } from "./db.js";
import { requireArtistProfileAccess, requireAuth, requireRole } from "./permissions.js";
import { BoHttpError } from "./types.js";
import { triggerWorkflowEvent } from "./workflowEngine.js";

export interface CatalogItemRow {
  id: string;
  code: string;
  city_ref?: string;
  label: string;
  dimensions: string;
  city_stock: number;
  sort_order: number;
  active: boolean;
}

export interface ArbitrationLine {
  code: string;
  cityRef: string;
  label: string;
  cityStock: number;
  requestedTotal: number;
  grantedTotal: number;
  exceedsStock: boolean;
  remainingToAllocate: number;
}

export interface MatrixSubRow {
  kind: "artist" | "collective";
  id: string;
  label: string;
  items: Record<string, number>;
  notes?: string;
}

export interface MatrixVenueBlock {
  venueId: string;
  venueName: string;
  address: string;
  deliveryPoint: string;
  referentName: string;
  referentEmail: string;
  rows: MatrixSubRow[];
  subtotals: Record<string, number>;
}

export interface MatrixDeliveryPointBlock {
  deliveryPoint: string;
  venues: MatrixVenueBlock[];
  totals: Record<string, number>;
}

/**
 * Calcul pur et déterministe de l'arbitrage matériel (L4.3).
 * Prend en compte les demandes artistes ET les besoins collectifs des lieux (ex. Concerts).
 */
export function computeEquipmentArbitration(
  catalog: Array<Pick<CatalogItemRow, "code" | "city_ref" | "label" | "city_stock">>,
  requests: Array<{
    mode?: string;
    requested_items?: Record<string, number> | null;
    granted_items?: Record<string, number> | null;
  }>,
  collectiveAllocations: Array<{ items?: Record<string, number> | null }> = []
): {
  lines: ArbitrationLine[];
  overStock: ArbitrationLine[];
  okItems: ArbitrationLine[];
  hasAnyOverGrant: boolean;
} {
  const lines: ArbitrationLine[] = catalog.map((item) => {
    let requestedTotal = 0;
    let grantedTotal = 0;

    for (const req of requests) {
      if (req.mode === "none") continue;
      const reqQty = Math.max(0, Number(req.requested_items?.[item.code] ?? 0) || 0);
      const grantSource = req.granted_items ?? req.requested_items;
      const grantQty = Math.max(0, Number(grantSource?.[item.code] ?? 0) || 0);
      requestedTotal += reqQty;
      grantedTotal += grantQty;
    }

    for (const alloc of collectiveAllocations) {
      const qty = Math.max(0, Number(alloc.items?.[item.code] ?? 0) || 0);
      requestedTotal += qty;
      grantedTotal += qty;
    }

    const cityStock = Math.max(0, Number(item.city_stock) || 0);
    return {
      code: item.code,
      cityRef: String(item.city_ref || ""),
      label: item.label,
      cityStock,
      requestedTotal,
      grantedTotal,
      exceedsStock: requestedTotal > cityStock || grantedTotal > cityStock,
      remainingToAllocate: cityStock - grantedTotal,
    };
  });

  const overStock = lines.filter((l) => l.exceedsStock);
  const okItems = lines.filter((l) => !l.exceedsStock);
  const hasAnyOverGrant = lines.some((l) => l.grantedTotal > l.cityStock);

  return { lines, overStock, okItems, hasAnyOverGrant };
}

/**
 * Construit le tableau matriciel groupé par point de livraison → lieu → artistes / collectif.
 */
export function buildEquipmentMatrix(params: {
  venues: Array<{
    id: string;
    name: string;
    address: string;
    deliveryPoint: string;
    referentName: string;
    referentEmail: string;
  }>;
  requests: Array<{
    id: string;
    artistName: string;
    venueId: string | null;
    mode: string;
    requested_items: Record<string, number>;
    granted_items: Record<string, number> | null;
    comment: string;
  }>;
  collectiveAllocations: Array<{
    id: string;
    venueId: string;
    label: string;
    items: Record<string, number>;
    notes: string;
  }>;
}): {
  deliveryPoints: MatrixDeliveryPointBlock[];
  grandTotals: Record<string, number>;
} {
  const addItems = (target: Record<string, number>, src: Record<string, number>) => {
    for (const [code, qty] of Object.entries(src)) {
      const n = Math.max(0, Number(qty) || 0);
      if (n > 0) target[code] = (target[code] || 0) + n;
    }
  };

  const venueBlocks = new Map<string, MatrixVenueBlock>();
  for (const v of params.venues) {
    venueBlocks.set(v.id, {
      venueId: v.id,
      venueName: v.name,
      address: v.address,
      deliveryPoint: v.deliveryPoint || "Point 2",
      referentName: v.referentName,
      referentEmail: v.referentEmail,
      rows: [],
      subtotals: {},
    });
  }

  // Besoins collectifs (ex. Concert : 34 bancs)
  for (const alloc of params.collectiveAllocations) {
    const block = venueBlocks.get(alloc.venueId);
    if (!block) continue;
    block.rows.push({
      kind: "collective",
      id: alloc.id,
      label: alloc.label,
      items: alloc.items,
      notes: alloc.notes,
    });
    addItems(block.subtotals, alloc.items);
  }

  // Demandes artistes
  for (const req of params.requests) {
    if (req.mode === "none") continue;
    const effective = req.granted_items ?? req.requested_items ?? {};
    const vid = req.venueId || "unplaced";
    let block = venueBlocks.get(vid);
    if (!block) {
      block = {
        venueId: "unplaced",
        venueName: "Non placé",
        address: "",
        deliveryPoint: "Point 2",
        referentName: "",
        referentEmail: "",
        rows: [],
        subtotals: {},
      };
      venueBlocks.set("unplaced", block);
    }
    block.rows.push({
      kind: "artist",
      id: req.id,
      label: req.artistName,
      items: effective,
      notes: req.comment,
    });
    addItems(block.subtotals, effective);
  }

  // Regrouper par point de livraison
  const pointMap = new Map<string, MatrixDeliveryPointBlock>();
  const grandTotals: Record<string, number> = {};

  for (const block of venueBlocks.values()) {
    const key = block.deliveryPoint || "Point 2";
    let pointBlock = pointMap.get(key);
    if (!pointBlock) {
      pointBlock = { deliveryPoint: key, venues: [], totals: {} };
      pointMap.set(key, pointBlock);
    }
    pointBlock.venues.push(block);
    addItems(pointBlock.totals, block.subtotals);
    addItems(grandTotals, block.subtotals);
  }

  const deliveryPoints = Array.from(pointMap.values()).sort((a, b) =>
    a.deliveryPoint.localeCompare(b.deliveryPoint, "fr")
  );

  return { deliveryPoints, grandTotals };
}

export async function getActiveEditionForEquipment() {
  const db = getSupabaseAdmin();
  const { data: edition } = await db
    .from("editions")
    .select("*")
    .neq("status", "archived")
    .order("year", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!edition) throw new BoHttpError(500, "Aucune édition active.", "EDITION_NOT_FOUND");
  return edition;
}

export async function loadEquipmentSnapshotData(editionId: string) {
  const db = getSupabaseAdmin();

  const [{ data: catalog }, { data: apps }, { data: venues }, { data: order }, allocRes] = await Promise.all([
    db.from("equipment_items").select("*").eq("active", true).order("sort_order", { ascending: true }),
    db
      .from("applications")
      .select("id, artist_profile_id, submitted_by_person_id")
      .eq("edition_id", editionId)
      .eq("status", "retained"),
    db.from("venues").select("*").eq("active", true).order("name", { ascending: true }),
    db.from("orders").select("*").eq("edition_id", editionId).maybeSingle(),
    db.from("venue_equipment_allocations").select("*").eq("edition_id", editionId).order("label", { ascending: true }),
  ]);

  const collectiveRows = allocRes.error ? [] : (allocRes.data ?? []);
  const retainedApps = apps ?? [];
  const appIds = retainedApps.map((a) => String(a.id));
  const profileIds = Array.from(new Set(retainedApps.map((a) => String(a.artist_profile_id))));
  const referentIds = Array.from(
    new Set((venues ?? []).map((v) => v.referent_person_id).filter(Boolean).map(String))
  );

  const [{ data: profiles }, { data: placements }, { data: requests }, { data: referents }] = await Promise.all([
    profileIds.length > 0
      ? db.from("artist_profiles").select("id, display_name").in("id", profileIds)
      : Promise.resolve({ data: [] }),
    appIds.length > 0
      ? db.from("placements").select("application_id, venue_id").in("application_id", appIds)
      : Promise.resolve({ data: [] }),
    appIds.length > 0
      ? db.from("equipment_requests").select("*").in("application_id", appIds)
      : Promise.resolve({ data: [] }),
    referentIds.length > 0
      ? db.from("people").select("id, full_name, email").in("id", referentIds)
      : Promise.resolve({ data: [] }),
  ]);

  const profMap = new Map((profiles ?? []).map((p) => [String(p.id), String(p.display_name)]));
  const plMap = new Map((placements ?? []).map((p) => [String(p.application_id), String(p.venue_id)]));
  const refMap = new Map(
    (referents ?? []).map((r) => [String(r.id), { name: String(r.full_name || ""), email: String(r.email || "") }])
  );
  const appById = new Map(retainedApps.map((a) => [String(a.id), a]));

  const venueList = (venues ?? []).map((v) => {
    const ref = v.referent_person_id ? refMap.get(String(v.referent_person_id)) : undefined;
    return {
      id: String(v.id),
      name: String(v.name),
      address: String(v.address || ""),
      deliveryPoint: String((v as Record<string, unknown>).delivery_point || "Point 2"),
      referentName: ref?.name || "",
      referentEmail: ref?.email || "",
    };
  });
  const venueMap = new Map(venueList.map((v) => [v.id, v]));

  const reqRows = (requests ?? []).map((r) => {
    const app = appById.get(String(r.application_id));
    const venueId = plMap.get(String(r.application_id)) || null;
    const venue = venueId ? venueMap.get(venueId) : undefined;
    return {
      id: String(r.id),
      application_id: String(r.application_id),
      artistName: app ? profMap.get(String(app.artist_profile_id)) || "Artiste" : "Artiste",
      venueId,
      venueName: venue?.name || "Non placé",
      deliveryPoint: venue?.deliveryPoint || "Point 2",
      mode: String(r.mode),
      requested_items: (r.requested_items || {}) as Record<string, number>,
      granted_items: (r.granted_items ?? null) as Record<string, number> | null,
      needs_electricity: Boolean(r.needs_electricity),
      comment: String(r.comment || ""),
    };
  });

  const venueAllocations = collectiveRows.map((a) => {
    const venue = venueMap.get(String(a.venue_id));
    return {
      id: String(a.id),
      venueId: String(a.venue_id),
      venueName: venue?.name || "Lieu",
      deliveryPoint: venue?.deliveryPoint || "Point 2",
      label: String(a.label),
      items: (a.items || {}) as Record<string, number>,
      notes: String(a.notes || ""),
    };
  });

  const arbitration = computeEquipmentArbitration(
    (catalog ?? []) as CatalogItemRow[],
    reqRows,
    venueAllocations
  );
  const matrix = buildEquipmentMatrix({
    venues: venueList,
    requests: reqRows,
    collectiveAllocations: venueAllocations,
  });

  return {
    catalog: (catalog ?? []) as CatalogItemRow[],
    venues: venueList,
    retainedApps,
    requests: reqRows,
    venueAllocations,
    arbitration,
    matrix,
    order: order ?? null,
  };
}

export async function handleEquipmentCatalog(req: VercelRequest, res: VercelResponse) {
  requireAuth(await resolveAuthContext(req));
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from("equipment_items")
    .select("*")
    .eq("active", true)
    .order("sort_order", { ascending: true });

  if (error) throw new BoHttpError(500, "Impossible de charger le catalogue.", "CATALOG_LOAD_FAILED");
  return res.status(200).json({ items: data ?? [] });
}

export async function handleOrgaEquipmentCatalogSave(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const body = (req.body || {}) as Record<string, unknown>;
  const db = getSupabaseAdmin();

  const id = body.id ? String(body.id).trim() : null;
  const label = String(body.label || "").trim().slice(0, 100);
  const dimensions = String(body.dimensions || "").trim().slice(0, 100);
  const cityRef = String(body.city_ref ?? "").trim().slice(0, 10);
  const cityStock = Math.max(0, Math.min(9999, Math.round(Number(body.city_stock ?? 0) || 0)));

  if (!label) throw new BoHttpError(400, "Libellé d'article requis.", "MISSING_LABEL");

  let saved: Record<string, unknown>;
  if (id) {
    const updatePayload: Record<string, unknown> = { label, dimensions, city_stock: cityStock };
    if (body.city_ref !== undefined) updatePayload.city_ref = cityRef;
    if (body.active !== undefined) updatePayload.active = Boolean(body.active);
    const { data, error } = await db
      .from("equipment_items")
      .update(updatePayload)
      .eq("id", id)
      .select("*")
      .single();
    if (error || !data) throw new BoHttpError(500, "Mise à jour impossible.", "CATALOG_UPDATE_FAILED");
    saved = data;
  } else {
    const code =
      label
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "")
        .slice(0, 32) || `item_${Date.now().toString(36)}`;
    const insertPayload: Record<string, unknown> = {
      code,
      label,
      dimensions,
      city_stock: cityStock,
      sort_order: 50,
      active: true,
    };
    if (cityRef) insertPayload.city_ref = cityRef;
    const { data, error } = await db
      .from("equipment_items")
      .insert(insertPayload)
      .select("*")
      .single();
    if (error || !data) throw new BoHttpError(500, "Ajout impossible.", "CATALOG_INSERT_FAILED");
    saved = data;
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: id ? "orga.equipment_item_updated" : "orga.equipment_item_created",
    entityType: "equipment_items",
    entityId: String(saved.id),
    payload: { label, dimensions, cityRef, cityStock },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, item: saved });
}

export async function handleArtistEquipmentGet(req: VercelRequest, res: VercelResponse) {
  const ctx = requireAuth(await resolveAuthContext(req));
  const profileId =
    String(Array.isArray(req.query.profileId) ? req.query.profileId[0] : req.query.profileId || "").trim() ||
    ctx.artistProfileIds[0] ||
    "";
  if (!profileId) throw new BoHttpError(404, "Aucune fiche artiste.", "NO_PROFILE");
  requireArtistProfileAccess(ctx, profileId);

  const edition = await getActiveEditionForEquipment();
  const db = getSupabaseAdmin();

  const [{ data: catalog }, { data: app }] = await Promise.all([
    db.from("equipment_items").select("*").eq("active", true).order("sort_order", { ascending: true }),
    db
      .from("applications")
      .select("id, status")
      .eq("edition_id", edition.id)
      .eq("artist_profile_id", profileId)
      .maybeSingle(),
  ]);

  let request = null;
  let venueName = "";
  let referentName = "";

  if (app) {
    const [{ data: reqRow }, { data: placement }] = await Promise.all([
      db.from("equipment_requests").select("*").eq("application_id", app.id).maybeSingle(),
      db.from("placements").select("venue_id").eq("application_id", app.id).maybeSingle(),
    ]);
    request = reqRow ?? null;

    if (placement?.venue_id) {
      const { data: venue } = await db
        .from("venues")
        .select("name, referent_person_id")
        .eq("id", placement.venue_id)
        .maybeSingle();
      if (venue) {
        venueName = String(venue.name);
        if (venue.referent_person_id) {
          const { data: ref } = await db
            .from("people")
            .select("full_name")
            .eq("id", venue.referent_person_id)
            .maybeSingle();
          referentName = String(ref?.full_name || "");
        }
      }
    }
  }

  return res.status(200).json({
    edition,
    applicationId: app?.id ?? null,
    catalog: catalog ?? [],
    request,
    venueName,
    referentName,
  });
}

export async function handleArtistEquipmentSave(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireAuth(await resolveAuthContext(req));
  const edition = await getActiveEditionForEquipment();

  if (edition.equipment_close_at && Date.now() > new Date(edition.equipment_close_at).getTime()) {
    throw new BoHttpError(403, "La période de demande de matériel est close.", "EQUIPMENT_CLOSED");
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const applicationId = String(body.applicationId || "").trim();
  if (!applicationId) throw new BoHttpError(400, "applicationId requis.", "MISSING_APP_ID");

  const db = getSupabaseAdmin();
  const { data: app } = await db
    .from("applications")
    .select("id, artist_profile_id")
    .eq("id", applicationId)
    .maybeSingle();
  if (!app) throw new BoHttpError(404, "Candidature introuvable.", "APP_NOT_FOUND");
  requireArtistProfileAccess(ctx, String(app.artist_profile_id));

  const mode = body.mode === "same" || body.mode === "none" ? body.mode : "custom";
  const rawItems = (body.requestedItems || {}) as Record<string, unknown>;
  const requestedItems: Record<string, number> = {};
  if (mode !== "none") {
    for (const [k, v] of Object.entries(rawItems)) {
      const n = Math.max(0, Math.min(50, Math.round(Number(v) || 0)));
      if (n > 0) requestedItems[k] = n;
    }
  }

  const nowIso = new Date().toISOString();
  const { data: saved, error } = await db
    .from("equipment_requests")
    .upsert(
      {
        application_id: applicationId,
        mode,
        requested_items: requestedItems,
        needs_electricity: Boolean(body.needsElectricity),
        comment: String(body.comment || "").trim().slice(0, 1000),
        submitted_at: nowIso,
      },
      { onConflict: "application_id" }
    )
    .select("*")
    .single();

  if (error || !saved) {
    throw new BoHttpError(500, "Impossible d'enregistrer votre demande matériel.", "EQUIPMENT_SAVE_FAILED");
  }

  const { data: step } = await db
    .from("workflow_steps")
    .select("id")
    .eq("edition_id", edition.id)
    .eq("code", "request_equipment")
    .maybeSingle();
  if (step) {
    await db
      .from("tasks")
      .update({ status: "done", completed_at: nowIso })
      .eq("workflow_step_id", step.id)
      .eq("application_id", applicationId);
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "artist.equipment_requested",
    entityType: "equipment_requests",
    entityId: String(saved.id),
    payload: { mode, requestedItems, needsElectricity: saved.needs_electricity },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, request: saved });
}

export async function handleOrgaEquipmentOverview(req: VercelRequest, res: VercelResponse) {
  requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEditionForEquipment();
  const data = await loadEquipmentSnapshotData(String(edition.id));

  return res.status(200).json({
    edition,
    catalog: data.catalog,
    venues: data.venues,
    requests: data.requests,
    venueAllocations: data.venueAllocations,
    arbitration: data.arbitration,
    matrix: data.matrix,
    order: data.order,
  });
}

export async function handleOrgaEquipmentGrant(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const body = (req.body || {}) as Record<string, unknown>;
  const requestId = String(body.requestId || "").trim();
  const grantedItems = (body.grantedItems || {}) as Record<string, number>;

  if (!requestId) throw new BoHttpError(400, "requestId requis.", "MISSING_REQUEST_ID");

  const clean: Record<string, number> = {};
  for (const [k, v] of Object.entries(grantedItems)) {
    const n = Math.max(0, Math.min(50, Math.round(Number(v) || 0)));
    if (n > 0) clean[k] = n;
  }

  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from("equipment_requests")
    .update({
      granted_items: clean,
      arbitrated_at: new Date().toISOString(),
      arbitrated_by: ctx.person.id,
    })
    .eq("id", requestId)
    .select("*")
    .single();

  if (error || !data) {
    throw new BoHttpError(500, "Impossible d'enregistrer l'arbitrage.", "GRANT_SAVE_FAILED");
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "orga.equipment_granted",
    entityType: "equipment_requests",
    entityId: requestId,
    payload: { grantedItems: clean },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, request: data });
}

export async function handleOrgaVenueAllocationSave(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEditionForEquipment();
  const body = (req.body || {}) as Record<string, unknown>;

  const id = body.id ? String(body.id).trim() : null;
  const venueId = String(body.venueId || "").trim();
  const label = String(body.label || "").trim().slice(0, 80);
  const notes = String(body.notes || "").trim().slice(0, 400);
  const rawItems = (body.items || {}) as Record<string, unknown>;

  if (!venueId || !label) {
    throw new BoHttpError(400, "Lieu et libellé requis (ex. Concert, Accueil).", "MISSING_FIELDS");
  }

  const cleanItems: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawItems)) {
    const n = Math.max(0, Math.min(200, Math.round(Number(v) || 0)));
    if (n > 0) cleanItems[k] = n;
  }

  const db = getSupabaseAdmin();
  let saved: Record<string, unknown>;
  if (id) {
    const { data, error } = await db
      .from("venue_equipment_allocations")
      .update({ venue_id: venueId, label, items: cleanItems, notes })
      .eq("id", id)
      .select("*")
      .single();
    if (error || !data) throw new BoHttpError(500, "Mise à jour impossible.", "ALLOC_UPDATE_FAILED");
    saved = data;
  } else {
    const { data, error } = await db
      .from("venue_equipment_allocations")
      .upsert(
        { edition_id: edition.id, venue_id: venueId, label, items: cleanItems, notes },
        { onConflict: "edition_id,venue_id,label" }
      )
      .select("*")
      .single();
    if (error || !data) throw new BoHttpError(500, "Ajout impossible (vérifiez la migration 0002).", "ALLOC_INSERT_FAILED");
    saved = data;
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "orga.venue_allocation_saved",
    entityType: "venue_equipment_allocations",
    entityId: String(saved.id),
    payload: { venueId, label, items: cleanItems },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, allocation: saved });
}

export async function handleOrgaVenueAllocationDelete(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const body = (req.body || {}) as Record<string, unknown>;
  const id = String(body.id || "").trim();
  if (!id) throw new BoHttpError(400, "id requis.", "MISSING_ID");

  const db = getSupabaseAdmin();
  const { error } = await db.from("venue_equipment_allocations").delete().eq("id", id);
  if (error) throw new BoHttpError(500, "Suppression impossible.", "ALLOC_DELETE_FAILED");

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "orga.venue_allocation_deleted",
    entityType: "venue_equipment_allocations",
    entityId: id,
    payload: {},
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true });
}

export async function handleOrgaVenueDeliveryPoint(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const body = (req.body || {}) as Record<string, unknown>;
  const venueId = String(body.venueId || "").trim();
  const deliveryPoint = String(body.deliveryPoint || "").trim().slice(0, 40);
  if (!venueId || !deliveryPoint) throw new BoHttpError(400, "venueId et deliveryPoint requis.", "MISSING_FIELDS");

  const db = getSupabaseAdmin();
  const { error } = await db
    .from("venues")
    .update({ delivery_point: deliveryPoint })
    .eq("id", venueId);
  if (error) throw new BoHttpError(500, "Mise à jour du point de livraison impossible.", "DELIVERY_POINT_FAILED");

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "orga.venue_delivery_point_updated",
    entityType: "venues",
    entityId: venueId,
    payload: { deliveryPoint },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true });
}

export async function handleOrgaEquipmentFreeze(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEditionForEquipment();
  const data = await loadEquipmentSnapshotData(String(edition.id));

  if (data.arbitration.hasAnyOverGrant) {
    throw new BoHttpError(
      409,
      "Impossible de figer : certains articles dépassent encore le stock de la Ville.",
      "OVER_STOCK"
    );
  }

  const db = getSupabaseAdmin();
  const nowIso = new Date().toISOString();
  const { data: order, error } = await db
    .from("orders")
    .upsert(
      {
        edition_id: edition.id,
        status: "frozen",
        frozen_at: nowIso,
        frozen_by: ctx.person.id,
        snapshot: {
          deliveryPoints: data.matrix.deliveryPoints,
          grandTotals: data.matrix.grandTotals,
          arbitration: data.arbitration.lines,
        },
      },
      { onConflict: "edition_id" }
    )
    .select("*")
    .single();

  if (error || !order) throw new BoHttpError(500, "Impossible de figer la commande.", "ORDER_FREEZE_FAILED");

  for (const app of data.retainedApps) {
    if (app.submitted_by_person_id) {
      await triggerWorkflowEvent({
        editionId: String(edition.id),
        eventName: "order_frozen",
        personId: String(app.submitted_by_person_id),
        applicationId: String(app.id),
      });
    }
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "orga.equipment_order_frozen",
    entityType: "orders",
    entityId: String(order.id),
    payload: {
      deliveryPointsCount: data.matrix.deliveryPoints.length,
      grandTotals: data.matrix.grandTotals,
    },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, order });
}
