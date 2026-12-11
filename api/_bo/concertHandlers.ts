// L3.6 — Créneaux concerts (7/jour, premier arrivé premier servi, validation orga).
// Anti-double réservation garanti en base par l'index unique partiel `uq_slot_bookings_active_slot`.

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { clientIp } from "../_admin.js";
import { writeAuditLog } from "./audit.js";
import { resolveAuthContext } from "./auth.js";
import { getSupabaseAdmin } from "./db.js";
import { isOrga, requireArtistProfileAccess, requireAuth, requireRole } from "./permissions.js";
import { BoHttpError } from "./types.js";

async function getActiveEdition() {
  const db = getSupabaseAdmin();
  const { data: edition } = await db
    .from("editions")
    .select("id, year, label, festival_day1_date, festival_day2_date")
    .neq("status", "archived")
    .order("year", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!edition) {
    throw new BoHttpError(500, "Aucune édition active.", "EDITION_NOT_FOUND");
  }
  return edition;
}

export async function handleConcertSlotsList(req: VercelRequest, res: VercelResponse) {
  const ctx = requireAuth(await resolveAuthContext(req));
  const edition = await getActiveEdition();
  const db = getSupabaseAdmin();
  const orgaView = isOrga(ctx);

  const requestedProfileId = String(
    Array.isArray(req.query.profileId) ? req.query.profileId[0] : req.query.profileId || ""
  ).trim();
  const artistProfileId = requestedProfileId || ctx.artistProfileIds[0] || "";

  let myApplicationId: string | null = null;
  if (artistProfileId && ctx.artistProfileIds.includes(artistProfileId)) {
    const { data: myApp } = await db
      .from("applications")
      .select("id")
      .eq("edition_id", edition.id)
      .eq("artist_profile_id", artistProfileId)
      .maybeSingle();
    myApplicationId = myApp ? String(myApp.id) : null;
  }

  const [{ data: slots }, { data: bookings }, { data: concertApps }] = await Promise.all([
    db
      .from("concert_slots")
      .select("id, day_code, start_time, end_time, sort_order, venue_id")
      .eq("edition_id", edition.id)
      .order("day_code", { ascending: true })
      .order("sort_order", { ascending: true }),
    db
      .from("slot_bookings")
      .select("id, concert_slot_id, application_id, status, orga_note, validated_at")
      .in("status", ["chosen", "validated"]),
    orgaView
      ? db
          .from("applications")
          .select("id, artist_profile_id, status")
          .eq("edition_id", edition.id)
          .eq("status", "retained")
          .eq("proposition_type", "Concert / musique")
      : Promise.resolve({ data: [] }),
  ]);

  const activeBookings = bookings ?? [];
  const bookingBySlotId = new Map(activeBookings.map((b) => [String(b.concert_slot_id), b]));

  // Résoudre les noms d'ensembles uniquement pour la vue orga
  let nameByAppId = new Map<string, string>();
  if (orgaView) {
    const allAppIds = Array.from(
      new Set([
        ...activeBookings.map((b) => String(b.application_id)),
        ...(concertApps ?? []).map((a) => String(a.id)),
      ])
    );
    if (allAppIds.length > 0) {
      const { data: apps } = await db
        .from("applications")
        .select("id, artist_profile_id")
        .in("id", allAppIds);
      const profIds = Array.from(new Set((apps ?? []).map((a) => String(a.artist_profile_id))));
      const { data: profs } =
        profIds.length > 0
          ? await db.from("artist_profiles").select("id, display_name").in("id", profIds)
          : { data: [] };
      const profNameById = new Map((profs ?? []).map((p) => [String(p.id), String(p.display_name)]));
      nameByAppId = new Map(
        (apps ?? []).map((a) => [String(a.id), profNameById.get(String(a.artist_profile_id)) || "Ensemble"])
      );
    }
  }

  const enrichedSlots = (slots ?? []).map((s) => {
    const b = bookingBySlotId.get(String(s.id)) ?? null;
    const isMine = Boolean(b && myApplicationId && String(b.application_id) === myApplicationId);
    return {
      id: String(s.id),
      day_code: s.day_code as "sat" | "sun",
      start_time: String(s.start_time).slice(0, 5),
      end_time: String(s.end_time).slice(0, 5),
      taken: Boolean(b),
      isMine,
      booking: b
        ? {
            id: String(b.id),
            status: b.status as "chosen" | "validated",
            ensembleName: orgaView || isMine ? nameByAppId.get(String(b.application_id)) || null : null,
          }
        : null,
    };
  });

  const bookedAppIds = new Set(activeBookings.map((b) => String(b.application_id)));
  const unbookedEnsembles = orgaView
    ? (concertApps ?? [])
        .filter((a) => !bookedAppIds.has(String(a.id)))
        .map((a) => ({
          applicationId: String(a.id),
          displayName: nameByAppId.get(String(a.id)) || "Ensemble",
        }))
    : [];

  return res.status(200).json({
    edition,
    myApplicationId,
    slots: enrichedSlots,
    unbookedEnsembles,
  });
}

export async function handleConcertSlotBook(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }
  const ctx = requireAuth(await resolveAuthContext(req));
  const body = (req.body || {}) as Record<string, unknown>;
  const slotId = String(body.slotId || "").trim();
  const applicationId = String(body.applicationId || "").trim();

  if (!slotId || !applicationId) {
    throw new BoHttpError(400, "slotId et applicationId requis.", "MISSING_FIELDS");
  }

  const db = getSupabaseAdmin();
  const { data: app } = await db
    .from("applications")
    .select("id, artist_profile_id, status")
    .eq("id", applicationId)
    .maybeSingle();

  if (!app) throw new BoHttpError(404, "Candidature introuvable.", "APP_NOT_FOUND");
  requireArtistProfileAccess(ctx, String(app.artist_profile_id));

  // Vérifier si l'ensemble a déjà un créneau validé (non modifiable sans passer par l'orga)
  const { data: existingOwn } = await db
    .from("slot_bookings")
    .select("id, status")
    .eq("application_id", applicationId)
    .in("status", ["chosen", "validated"]);

  if ((existingOwn ?? []).some((b) => b.status === "validated") && !isOrga(ctx)) {
    throw new BoHttpError(
      409,
      "Votre créneau est déjà validé par l'organisation. Écrivez-nous pour le modifier.",
      "SLOT_ALREADY_VALIDATED"
    );
  }

  // Libérer un éventuel choix précédent non encore validé
  const previousChosenIds = (existingOwn ?? [])
    .filter((b) => b.status === "chosen")
    .map((b) => String(b.id));
  if (previousChosenIds.length > 0) {
    await db
      .from("slot_bookings")
      .update({ status: "cancelled" })
      .in("id", previousChosenIds);
  }

  // Insertion protégée par l'index unique partiel uq_slot_bookings_active_slot
  const { data: created, error } = await db
    .from("slot_bookings")
    .insert({
      concert_slot_id: slotId,
      application_id: applicationId,
      status: "chosen",
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new BoHttpError(
        409,
        "Ce créneau vient d'être pris par un autre ensemble. Choisissez-en un autre.",
        "SLOT_ALREADY_TAKEN"
      );
    }
    throw new BoHttpError(500, "Impossible de réserver ce créneau.", "SLOT_BOOK_FAILED");
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "concert.slot_chosen",
    entityType: "slot_bookings",
    entityId: String(created.id),
    payload: { slotId, applicationId },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, booking: created });
}

export async function handleOrgaConcertDecide(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const body = (req.body || {}) as Record<string, unknown>;
  const bookingId = String(body.bookingId || "").trim();
  const decision = body.decision === "refused" ? "refused" : "validated";
  const orgaNote = String(body.orgaNote || "").trim().slice(0, 400);

  if (!bookingId) throw new BoHttpError(400, "bookingId requis.", "MISSING_BOOKING_ID");

  const db = getSupabaseAdmin();
  const nowIso = new Date().toISOString();
  const { data: updated, error } = await db
    .from("slot_bookings")
    .update({
      status: decision,
      orga_note: orgaNote,
      validated_by: ctx.person.id,
      validated_at: decision === "validated" ? nowIso : null,
    })
    .eq("id", bookingId)
    .select("id, application_id, status")
    .single();

  if (error || !updated) {
    throw new BoHttpError(500, "Impossible de mettre à jour ce créneau.", "CONCERT_DECIDE_FAILED");
  }

  if (decision === "validated") {
    const { data: step } = await db
      .from("workflow_steps")
      .select("id")
      .eq("code", "choose_concert_slot")
      .limit(1)
      .maybeSingle();
    if (step) {
      await db
        .from("tasks")
        .update({ status: "done", completed_at: nowIso })
        .eq("workflow_step_id", step.id)
        .eq("application_id", updated.application_id);
    }
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: decision === "validated" ? "orga.concert_validated" : "orga.concert_refused",
    entityType: "slot_bookings",
    entityId: bookingId,
    payload: { decision, orgaNote },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, booking: updated });
}
