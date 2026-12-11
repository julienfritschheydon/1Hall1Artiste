// L3.2 & L3.3 — Fiches des lieux (venues, venue_facts, venue_zones) & Placement orga.
// L3.4 — Confirmation ou question sur « Mon lieu » côté artiste.

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { clientIp } from "../_admin.js";
import { writeAuditLog } from "./audit.js";
import { resolveAuthContext } from "./auth.js";
import { getSupabaseAdmin } from "./db.js";
import { requireArtistProfileAccess, requireAuth, requireRole } from "./permissions.js";
import { BoHttpError } from "./types.js";
import { triggerWorkflowEvent } from "./workflowEngine.js";

async function getActiveEdition() {
  const db = getSupabaseAdmin();
  const { data: edition } = await db
    .from("editions")
    .select("id, year, label")
    .neq("status", "archived")
    .order("year", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!edition) {
    throw new BoHttpError(500, "Aucune édition active.", "EDITION_NOT_FOUND");
  }
  return edition;
}

async function loadEnrichedVenues(editionId: string) {
  const db = getSupabaseAdmin();
  const [{ data: venues }, { data: facts }, { data: zones }, { data: apps }] = await Promise.all([
    db.from("venues").select("*").eq("active", true).order("name", { ascending: true }),
    db.from("venue_facts").select("*").order("sort_order", { ascending: true }),
    db.from("venue_zones").select("*").order("sort_order", { ascending: true }),
    db.from("applications").select("id").eq("edition_id", editionId).eq("status", "retained"),
  ]);

  const appIds = (apps ?? []).map((a) => String(a.id));
  let placements: Array<{ venue_id: string; status: string }> = [];
  if (appIds.length > 0) {
    const { data: pl } = await db
      .from("placements")
      .select("venue_id, status")
      .in("application_id", appIds);
    placements = (pl ?? []) as Array<{ venue_id: string; status: string }>;
  }

  const referentIds = Array.from(
    new Set((venues ?? []).map((v) => v.referent_person_id).filter(Boolean).map(String))
  );
  let refById = new Map<string, { full_name: string; email: string; phone: string }>();
  if (referentIds.length > 0) {
    const { data: refs } = await db
      .from("people")
      .select("id, full_name, email, phone")
      .in("id", referentIds);
    refById = new Map(
      (refs ?? []).map((r) => [
        String(r.id),
        { full_name: String(r.full_name || r.email), email: String(r.email), phone: String(r.phone || "") },
      ])
    );
  }

  return (venues ?? []).map((v) => {
    const vid = String(v.id);
    const vFacts = (facts ?? []).filter((f) => String(f.venue_id) === vid);
    const vZones = (zones ?? []).filter((z) => String(z.venue_id) === vid);
    const placedCount = placements.filter((p) => String(p.venue_id) === vid).length;
    const referent = v.referent_person_id ? refById.get(String(v.referent_person_id)) ?? null : null;
    return {
      ...v,
      referent,
      facts: vFacts,
      zones: vZones,
      placedCount,
    };
  });
}

export async function handleOrgaVenuesList(req: VercelRequest, res: VercelResponse) {
  requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEdition();
  const venues = await loadEnrichedVenues(edition.id);
  return res.status(200).json({ edition, venues });
}

export async function handleOrgaVenueSave(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const body = (req.body || {}) as Record<string, unknown>;
  const venueId = String(body.venueId || "").trim();
  if (!venueId) {
    throw new BoHttpError(400, "venueId requis.", "MISSING_VENUE_ID");
  }

  const db = getSupabaseAdmin();
  const op = String(body.op || "update-venue");

  if (op === "add-fact") {
    const label = String(body.label || "").trim().slice(0, 120);
    const details = String(body.details || "").trim().slice(0, 500);
    const category = String(body.category || "other");
    if (!label) throw new BoHttpError(400, "Libellé de contrainte requis.", "MISSING_LABEL");
    const { data, error } = await db
      .from("venue_facts")
      .insert({
        venue_id: venueId,
        category,
        label,
        details,
        requires_electricity: Boolean(body.requiresElectricity),
      })
      .select("*")
      .single();
    if (error) throw new BoHttpError(500, "Impossible d'ajouter la contrainte.", "FACT_INSERT_FAILED");
    await writeAuditLog({
      actorPersonId: ctx.person.id,
      action: "orga.venue_fact_added",
      entityType: "venues",
      entityId: venueId,
      payload: { label },
      ipAddress: clientIp(req),
    });
    return res.status(200).json({ ok: true, fact: data });
  }

  if (op === "add-zone") {
    const name = String(body.name || "").trim().slice(0, 100);
    const description = String(body.description || "").trim().slice(0, 300);
    if (!name) throw new BoHttpError(400, "Nom de zone requis.", "MISSING_ZONE_NAME");
    const { data, error } = await db
      .from("venue_zones")
      .insert({ venue_id: venueId, name, description, max_artists: 1 })
      .select("*")
      .single();
    if (error) throw new BoHttpError(500, "Impossible d'ajouter la zone.", "ZONE_INSERT_FAILED");
    await writeAuditLog({
      actorPersonId: ctx.person.id,
      action: "orga.venue_zone_added",
      entityType: "venues",
      entityId: venueId,
      payload: { name },
      ipAddress: clientIp(req),
    });
    return res.status(200).json({ ok: true, zone: data });
  }

  // Mise à jour fiche lieu
  const patch: Record<string, unknown> = {};
  if (typeof body.capacity === "number" && body.capacity >= 0) patch.capacity = Math.round(body.capacity);
  if (typeof body.address === "string") patch.address = body.address.trim().slice(0, 240);
  if (typeof body.notes === "string") patch.notes = body.notes.trim().slice(0, 1000);

  if (Object.keys(patch).length > 0) {
    const { error } = await db.from("venues").update(patch).eq("id", venueId);
    if (error) throw new BoHttpError(500, "Impossible de mettre à jour le lieu.", "VENUE_UPDATE_FAILED");
    await writeAuditLog({
      actorPersonId: ctx.person.id,
      action: "orga.venue_updated",
      entityType: "venues",
      entityId: venueId,
      payload: patch,
      ipAddress: clientIp(req),
    });
  }
  return res.status(200).json({ ok: true });
}

export async function handleOrgaPlacementList(req: VercelRequest, res: VercelResponse) {
  requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEdition();
  const db = getSupabaseAdmin();

  const [venues, { data: apps }] = await Promise.all([
    loadEnrichedVenues(edition.id),
    db
      .from("applications")
      .select(
        "id, artist_profile_id, submitted_by_person_id, proposition_type, discipline, artwork_format, artwork_count, dispositions, desired_neighbor, days_mode, status"
      )
      .eq("edition_id", edition.id)
      .eq("status", "retained")
      .order("submitted_at", { ascending: true }),
  ]);

  const retained = apps ?? [];
  const appIds = retained.map((a) => String(a.id));
  const profileIds = Array.from(new Set(retained.map((a) => String(a.artist_profile_id))));

  const [{ data: profiles }, { data: placements }] = await Promise.all([
    profileIds.length > 0
      ? db.from("artist_profiles").select("id, display_name, photo_path").in("id", profileIds)
      : Promise.resolve({ data: [] }),
    appIds.length > 0
      ? db.from("placements").select("*").in("application_id", appIds)
      : Promise.resolve({ data: [] }),
  ]);

  const profMap = new Map((profiles ?? []).map((p) => [String(p.id), p]));
  const plMap = new Map((placements ?? []).map((p) => [String(p.application_id), p]));

  const artists = retained.map((app) => {
    const prof = profMap.get(String(app.artist_profile_id));
    const pl = plMap.get(String(app.id)) ?? null;
    return {
      ...app,
      display_name: String(prof?.display_name || "Artiste"),
      photo_path: (prof?.photo_path as string | null) ?? null,
      placement: pl,
    };
  });

  return res.status(200).json({ edition, artists, venues });
}

export async function handleOrgaPlacementPropose(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEdition();
  const body = (req.body || {}) as Record<string, unknown>;
  const applicationId = String(body.applicationId || "").trim();
  const venueId = String(body.venueId || "").trim();
  const venueZoneId = body.venueZoneId ? String(body.venueZoneId).trim() : null;

  if (!applicationId || !venueId) {
    throw new BoHttpError(400, "applicationId et venueId requis.", "MISSING_FIELDS");
  }

  const db = getSupabaseAdmin();
  const { data: app } = await db
    .from("applications")
    .select("id, submitted_by_person_id")
    .eq("id", applicationId)
    .maybeSingle();

  if (!app) {
    throw new BoHttpError(404, "Candidature introuvable.", "APP_NOT_FOUND");
  }

  const nowIso = new Date().toISOString();
  const { data: placement, error } = await db
    .from("placements")
    .upsert(
      {
        application_id: applicationId,
        venue_id: venueId,
        venue_zone_id: venueZoneId,
        status: "proposed",
        proposed_at: nowIso,
        confirmed_at: null,
      },
      { onConflict: "application_id" }
    )
    .select("*")
    .single();

  if (error || !placement) {
    throw new BoHttpError(500, "Impossible d'enregistrer le placement.", "PLACEMENT_SAVE_FAILED");
  }

  // Crée la tâche « Confirmer son lieu » chez l'artiste (relance à J+7 via L2.1)
  if (app.submitted_by_person_id) {
    await triggerWorkflowEvent({
      editionId: edition.id,
      eventName: "placement_proposed",
      personId: String(app.submitted_by_person_id),
      applicationId,
      venueId,
      dueAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    });
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "orga.placement_proposed",
    entityType: "placements",
    entityId: String(placement.id),
    payload: { applicationId, venueId, venueZoneId },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, placement });
}

// L3.4 — Lecture & confirmation de « Mon lieu » côté artiste
export async function handleArtistVenueGet(req: VercelRequest, res: VercelResponse) {
  const ctx = requireAuth(await resolveAuthContext(req));
  const profileId = String(
    Array.isArray(req.query.profileId) ? req.query.profileId[0] : req.query.profileId || ""
  ).trim() || ctx.artistProfileIds[0] || "";

  if (!profileId) throw new BoHttpError(404, "Aucune fiche artiste.", "NO_PROFILE");
  requireArtistProfileAccess(ctx, profileId);

  const edition = await getActiveEdition();
  const db = getSupabaseAdmin();

  const { data: app } = await db
    .from("applications")
    .select("id")
    .eq("edition_id", edition.id)
    .eq("artist_profile_id", profileId)
    .maybeSingle();

  if (!app) {
    return res.status(200).json({ placement: null, venue: null, zone: null, facts: [], referent: null });
  }

  const { data: placement } = await db
    .from("placements")
    .select("*")
    .eq("application_id", app.id)
    .maybeSingle();

  if (!placement) {
    return res.status(200).json({ placement: null, venue: null, zone: null, facts: [], referent: null });
  }

  const [{ data: venue }, { data: facts }, { data: zone }] = await Promise.all([
    db.from("venues").select("*").eq("id", placement.venue_id).maybeSingle(),
    db.from("venue_facts").select("*").eq("venue_id", placement.venue_id).order("sort_order", { ascending: true }),
    placement.venue_zone_id
      ? db.from("venue_zones").select("*").eq("id", placement.venue_zone_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  let referent = null;
  if (venue?.referent_person_id) {
    const { data: ref } = await db
      .from("people")
      .select("id, full_name, email, phone")
      .eq("id", venue.referent_person_id)
      .maybeSingle();
    referent = ref ?? null;
  }

  return res.status(200).json({
    placement,
    venue: venue ?? null,
    zone: zone ?? null,
    facts: facts ?? [],
    referent,
  });
}

export async function handleArtistPlacementRespond(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }
  const ctx = requireAuth(await resolveAuthContext(req));
  const body = (req.body || {}) as Record<string, unknown>;
  const placementId = String(body.placementId || "").trim();
  const decision = body.decision === "question" ? "question" : "confirmed";

  if (!placementId) throw new BoHttpError(400, "placementId requis.", "MISSING_PLACEMENT_ID");

  const db = getSupabaseAdmin();
  const { data: pl } = await db
    .from("placements")
    .select("id, application_id")
    .eq("id", placementId)
    .maybeSingle();
  if (!pl) throw new BoHttpError(404, "Placement introuvable.", "PLACEMENT_NOT_FOUND");

  const { data: app } = await db
    .from("applications")
    .select("id, artist_profile_id")
    .eq("id", pl.application_id)
    .single();
  requireArtistProfileAccess(ctx, String(app.artist_profile_id));

  const nowIso = new Date().toISOString();
  const { data: updated, error } = await db
    .from("placements")
    .update({
      status: decision,
      confirmed_at: decision === "confirmed" ? nowIso : null,
    })
    .eq("id", placementId)
    .select("*")
    .single();

  if (error) throw new BoHttpError(500, "Impossible d'enregistrer votre réponse.", "PLACEMENT_RESPOND_FAILED");

  // Si confirmé, marquer la tâche « Confirmer son lieu » comme faite (plus aucune relance !)
  if (decision === "confirmed") {
    const { data: step } = await db
      .from("workflow_steps")
      .select("id")
      .eq("code", "confirm_venue")
      .limit(1)
      .maybeSingle();
    if (step) {
      await db
        .from("tasks")
        .update({ status: "done", completed_at: nowIso })
        .eq("workflow_step_id", step.id)
        .eq("application_id", app.id);
    }
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: decision === "confirmed" ? "artist.placement_confirmed" : "artist.placement_question",
    entityType: "placements",
    entityId: placementId,
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, placement: updated });
}
