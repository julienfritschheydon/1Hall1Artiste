// L4.5, L4.6 & L4.7 — Chaîne terrain du matériel :
// - Référent (/referent, V4-Referent) : réception livraison Mairie ven. 18, remises sam. 19, retours dim. 20, écarts + photo
// - Artiste Jour J (V4-JourJ) : déclarer récupération, déclarer rendu, signaler un prêt/écart entre artistes
// - Orga Retours lundi (V4-Orga-Retours) : bilan global, résolution des écarts, envoi du bilan à la Ville

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { clientIp } from "../_admin.js";
import { writeAuditLog } from "./audit.js";
import { resolveAuthContext } from "./auth.js";
import { getSupabaseAdmin } from "./db.js";
import { getActiveEditionForEquipment, loadEquipmentSnapshotData } from "./equipmentHandlers.js";
import { sendTransactionalEmail } from "./mailer.js";
import { DEFAULT_ORDER_FORM_META } from "./orderPdf.js";
import { requireArtistProfileAccess, requireAuth, requireRole } from "./permissions.js";
import { BoHttpError } from "./types.js";

const PRIVATE_BUCKET = "backoffice-private";

async function uploadDiscrepancyPhoto(
  editionYear: number,
  handoverId: string,
  dataUrl: string
): Promise<string | null> {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mime = match[1];
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.byteLength > 2 * 1024 * 1024) {
    throw new BoHttpError(400, "Photo trop lourde (max 2 Mo).", "PHOTO_TOO_LARGE");
  }
  const path = `handovers/${editionYear}/${handoverId}-${Date.now()}.${ext}`;
  const db = getSupabaseAdmin();
  const { error } = await db.storage.from(PRIVATE_BUCKET).upload(path, buffer, {
    contentType: mime,
    upsert: true,
  });
  if (error) return null;
  return path;
}

export async function handleReferentOverview(req: VercelRequest, res: VercelResponse) {
  const ctx = requireAuth(await resolveAuthContext(req));
  const isOrga = ctx.person.roles.includes("orga");
  const isReferent = ctx.person.roles.includes("referent");
  if (!isOrga && !isReferent) {
    throw new BoHttpError(403, "Accès réservé aux référents de lieu ou à l'équipe orga.", "FORBIDDEN");
  }

  const edition = await getActiveEditionForEquipment();
  const data = await loadEquipmentSnapshotData(String(edition.id));
  const db = getSupabaseAdmin();

  const { data: allVenues } = await db
    .from("venues")
    .select("id, name, address, delivery_point, referent_person_id")
    .eq("active", true)
    .order("name", { ascending: true });

  const myVenues = (allVenues ?? []).filter(
    (v) => isOrga || String(v.referent_person_id || "") === ctx.person.id
  );
  const myVenueIds = myVenues.map((v) => String(v.id));

  const { data: handovers } =
    myVenueIds.length > 0
      ? await db
          .from("handovers")
          .select("*")
          .eq("edition_id", edition.id)
          .in("venue_id", myVenueIds)
      : { data: [] };

  const handoverRows = handovers ?? [];
  const reqByVenue = new Map<string, typeof data.requests>();
  for (const r of data.requests) {
    if (!r.venueId || r.mode === "none") continue;
    const list = reqByVenue.get(r.venueId) || [];
    list.push(r);
    reqByVenue.set(r.venueId, list);
  }

  const allocByVenue = new Map<string, typeof data.venueAllocations>();
  for (const a of data.venueAllocations) {
    const list = allocByVenue.get(a.venueId) || [];
    list.push(a);
    allocByVenue.set(a.venueId, list);
  }

  const venuesPayload = myVenues.map((v) => {
    const vid = String(v.id);
    const vRequests = reqByVenue.get(vid) || [];
    const vAllocs = allocByVenue.get(vid) || [];
    const expectedTotals: Record<string, number> = {};
    const add = (items: Record<string, number>) => {
      for (const [k, q] of Object.entries(items)) {
        const n = Number(q) || 0;
        if (n > 0) expectedTotals[k] = (expectedTotals[k] || 0) + n;
      }
    };
    vAllocs.forEach((a) => add(a.items));
    vRequests.forEach((r) => add(r.granted_items ?? r.requested_items ?? {}));

    const delivery =
      handoverRows.find((h) => String(h.venue_id) === vid && h.phase === "delivery" && !h.application_id) ||
      null;

    const artists = vRequests.map((r) => {
      const pickup =
        handoverRows.find(
          (h) => String(h.venue_id) === vid && String(h.application_id || "") === r.application_id && h.phase === "pickup"
        ) || null;
      const ret =
        handoverRows.find(
          (h) => String(h.venue_id) === vid && String(h.application_id || "") === r.application_id && h.phase === "return"
        ) || null;
      return {
        applicationId: r.application_id,
        artistName: r.artistName,
        expectedItems: r.granted_items ?? r.requested_items ?? {},
        pickup,
        returnHandover: ret,
      };
    });

    return {
      id: vid,
      name: String(v.name),
      address: String(v.address || ""),
      deliveryPoint: String((v as Record<string, unknown>).delivery_point || "Point 2"),
      expectedTotals,
      collectiveAllocations: vAllocs,
      delivery,
      artists,
    };
  });

  return res.status(200).json({
    edition,
    catalog: data.catalog,
    venues: venuesPayload,
  });
}

export async function handleReferentConfirm(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireAuth(await resolveAuthContext(req));
  const isOrga = ctx.person.roles.includes("orga");
  const isReferent = ctx.person.roles.includes("referent");
  if (!isOrga && !isReferent) {
    throw new BoHttpError(403, "Accès réservé aux référents ou à l'équipe orga.", "FORBIDDEN");
  }

  const edition = await getActiveEditionForEquipment();
  const body = (req.body || {}) as Record<string, unknown>;
  const venueId = String(body.venueId || "").trim();
  const applicationId = body.applicationId ? String(body.applicationId).trim() : null;
  const phase = body.phase === "delivery" || body.phase === "pickup" || body.phase === "return" ? body.phase : null;
  const status = body.status === "discrepancy" ? "discrepancy" : "confirmed";

  if (!venueId || !phase) {
    throw new BoHttpError(400, "venueId et phase (delivery|pickup|return) requis.", "MISSING_FIELDS");
  }

  const db = getSupabaseAdmin();
  if (!isOrga) {
    const { data: v } = await db.from("venues").select("referent_person_id").eq("id", venueId).maybeSingle();
    if (!v || String(v.referent_person_id || "") !== ctx.person.id) {
      throw new BoHttpError(403, "Vous n'êtes pas référent de ce lieu.", "NOT_VENUE_REFERENT");
    }
  }

  // Chercher une ligne existante pour (edition, venue, application_id, phase)
  let existingQuery = db
    .from("handovers")
    .select("*")
    .eq("edition_id", edition.id)
    .eq("venue_id", venueId)
    .eq("phase", phase);
  existingQuery = applicationId
    ? existingQuery.eq("application_id", applicationId)
    : existingQuery.is("application_id", null);

  const { data: existing } = await existingQuery.maybeSingle();
  const nowIso = new Date().toISOString();

  const discrepancyType =
    status === "discrepancy" &&
    (body.discrepancyType === "missing" || body.discrepancyType === "damaged" || body.discrepancyType === "other")
      ? body.discrepancyType
      : status === "discrepancy"
      ? "missing"
      : null;
  const discrepancyNote = status === "discrepancy" ? String(body.discrepancyNote || "").trim().slice(0, 600) : "";

  const basePayload = {
    edition_id: edition.id,
    venue_id: venueId,
    application_id: applicationId,
    phase,
    status,
    items_expected: (body.itemsExpected || existing?.items_expected || {}) as Record<string, number>,
    items_actual: (body.itemsActual || body.itemsExpected || existing?.items_expected || {}) as Record<string, number>,
    referent_confirmed_at: nowIso,
    referent_confirmed_by: ctx.person.id,
    discrepancy_type: discrepancyType,
    discrepancy_note: discrepancyNote,
  };

  let saved: Record<string, unknown>;
  if (existing) {
    const { data, error } = await db
      .from("handovers")
      .update(basePayload)
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error || !data) throw new BoHttpError(500, "Mise à jour impossible.", "HANDOVER_UPDATE_FAILED");
    saved = data;
  } else {
    const { data, error } = await db.from("handovers").insert(basePayload).select("*").single();
    if (error || !data) throw new BoHttpError(500, "Enregistrement impossible.", "HANDOVER_INSERT_FAILED");
    saved = data;
  }

  // Upload photo optionnelle si écart signalé
  if (status === "discrepancy" && typeof body.discrepancyPhotoDataUrl === "string" && body.discrepancyPhotoDataUrl) {
    const photoPath = await uploadDiscrepancyPhoto(
      Number(edition.year),
      String(saved.id),
      body.discrepancyPhotoDataUrl
    );
    if (photoPath) {
      await db.from("handovers").update({ discrepancy_photo_path: photoPath }).eq("id", saved.id);
      saved.discrepancy_photo_path = photoPath;
    }
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: status === "discrepancy" ? "referent.handover_discrepancy" : "referent.handover_confirmed",
    entityType: "handovers",
    entityId: String(saved.id),
    payload: { venueId, applicationId, phase, status, discrepancyType },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, handover: saved });
}

export async function handleArtistJourJGet(req: VercelRequest, res: VercelResponse) {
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

  if (!app) {
    return res.status(200).json({
      edition,
      catalog: catalog ?? [],
      applicationId: null,
      venue: null,
      referent: null,
      grantedItems: {},
      pickup: null,
      returnHandover: null,
    });
  }

  const [{ data: reqRow }, { data: placement }, { data: handovers }] = await Promise.all([
    db.from("equipment_requests").select("*").eq("application_id", app.id).maybeSingle(),
    db.from("placements").select("venue_id").eq("application_id", app.id).maybeSingle(),
    db.from("handovers").select("*").eq("edition_id", edition.id).eq("application_id", app.id),
  ]);

  let venue = null;
  let referent = null;
  if (placement?.venue_id) {
    const { data: v } = await db
      .from("venues")
      .select("id, name, address, referent_person_id")
      .eq("id", placement.venue_id)
      .maybeSingle();
    if (v) {
      venue = { id: String(v.id), name: String(v.name), address: String(v.address || "") };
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
  }

  const grantedItems =
    reqRow && reqRow.mode !== "none"
      ? ((reqRow.granted_items ?? reqRow.requested_items ?? {}) as Record<string, number>)
      : {};

  return res.status(200).json({
    edition,
    catalog: catalog ?? [],
    applicationId: String(app.id),
    venue,
    referent,
    grantedItems,
    pickup: (handovers ?? []).find((h) => h.phase === "pickup") ?? null,
    returnHandover: (handovers ?? []).find((h) => h.phase === "return") ?? null,
  });
}

export async function handleArtistJourJDeclare(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireAuth(await resolveAuthContext(req));
  const edition = await getActiveEditionForEquipment();
  const body = (req.body || {}) as Record<string, unknown>;

  const applicationId = String(body.applicationId || "").trim();
  const phase = body.phase === "return" ? "return" : "pickup";
  const artistNote = String(body.artistNote || "").trim().slice(0, 500);
  if (!applicationId) throw new BoHttpError(400, "applicationId requis.", "MISSING_APP_ID");

  const db = getSupabaseAdmin();
  const { data: app } = await db
    .from("applications")
    .select("id, artist_profile_id")
    .eq("id", applicationId)
    .maybeSingle();
  if (!app) throw new BoHttpError(404, "Candidature introuvable.", "APP_NOT_FOUND");
  requireArtistProfileAccess(ctx, String(app.artist_profile_id));

  const [{ data: placement }, { data: reqRow }, { data: existing }] = await Promise.all([
    db.from("placements").select("venue_id").eq("application_id", applicationId).maybeSingle(),
    db.from("equipment_requests").select("*").eq("application_id", applicationId).maybeSingle(),
    db
      .from("handovers")
      .select("*")
      .eq("edition_id", edition.id)
      .eq("application_id", applicationId)
      .eq("phase", phase)
      .maybeSingle(),
  ]);

  if (!placement?.venue_id) {
    throw new BoHttpError(400, "Vous devez être placé dans un lieu pour déclarer votre matériel.", "NO_VENUE");
  }

  const expectedItems =
    reqRow && reqRow.mode !== "none"
      ? ((reqRow.granted_items ?? reqRow.requested_items ?? {}) as Record<string, number>)
      : {};
  const nowIso = new Date().toISOString();

  const payload = {
    edition_id: edition.id,
    venue_id: placement.venue_id,
    application_id: applicationId,
    phase,
    status: existing?.status === "confirmed" ? "confirmed" : "artist_declared",
    items_expected: expectedItems,
    items_actual: expectedItems,
    artist_declared_at: nowIso,
    artist_declared_by: ctx.person.id,
    artist_note: artistNote,
  };

  let saved: Record<string, unknown>;
  if (existing) {
    const { data, error } = await db
      .from("handovers")
      .update(payload)
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error || !data) throw new BoHttpError(500, "Enregistrement impossible.", "JOURJ_UPDATE_FAILED");
    saved = data;
  } else {
    const { data, error } = await db.from("handovers").insert(payload).select("*").single();
    if (error || !data) throw new BoHttpError(500, "Enregistrement impossible.", "JOURJ_INSERT_FAILED");
    saved = data;
  }

  // Compléter la tâche workflow correspondante
  const stepCode = phase === "pickup" ? "pickup_equipment" : "return_equipment";
  const { data: step } = await db
    .from("workflow_steps")
    .select("id")
    .eq("edition_id", edition.id)
    .eq("code", stepCode)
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
    action: phase === "pickup" ? "artist.equipment_picked_up" : "artist.equipment_returned",
    entityType: "handovers",
    entityId: String(saved.id),
    payload: { phase, artistNote },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, handover: saved });
}

export async function handleOrgaReturnsOverview(req: VercelRequest, res: VercelResponse) {
  requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEditionForEquipment();
  const data = await loadEquipmentSnapshotData(String(edition.id));
  const db = getSupabaseAdmin();

  const { data: handovers } = await db
    .from("handovers")
    .select("*")
    .eq("edition_id", edition.id)
    .order("updated_at", { ascending: false });

  const allHandovers = handovers ?? [];
  const venueMap = new Map(data.venues.map((v) => [v.id, v]));
  const reqByApp = new Map(data.requests.map((r) => [r.application_id, r]));

  let totalExpectedPieces = 0;
  for (const qty of Object.values(data.matrix.grandTotals)) {
    totalExpectedPieces += Number(qty) || 0;
  }

  let returnedPieces = 0;
  for (const h of allHandovers) {
    if (h.phase === "return" && (h.status === "confirmed" || h.status === "resolved" || h.status === "artist_declared")) {
      const actual = (h.items_actual || {}) as Record<string, number>;
      for (const qty of Object.values(actual)) {
        returnedPieces += Number(qty) || 0;
      }
    }
  }

  const discrepancies = await Promise.all(
    allHandovers
      .filter((h) => h.status === "discrepancy" || h.status === "resolved")
      .map(async (h) => {
        const venue = venueMap.get(String(h.venue_id));
        const reqInfo = h.application_id ? reqByApp.get(String(h.application_id)) : undefined;
        let photoUrl: string | null = null;
        if (h.discrepancy_photo_path) {
          const { data: signed } = await db.storage
            .from(PRIVATE_BUCKET)
            .createSignedUrl(String(h.discrepancy_photo_path), 3600);
          photoUrl = signed?.signedUrl || null;
        }
        return {
          id: String(h.id),
          venueId: String(h.venue_id),
          venueName: venue?.name || "Lieu",
          artistName: reqInfo?.artistName || "Livraison globale",
          phase: String(h.phase),
          status: String(h.status),
          discrepancyType: h.discrepancy_type ? String(h.discrepancy_type) : "other",
          discrepancyNote: String(h.discrepancy_note || ""),
          artistNote: String(h.artist_note || ""),
          photoUrl,
          resolvedAt: h.resolved_at ? String(h.resolved_at) : null,
        };
      })
  );

  const openDiscrepancyVenueIds = new Set(
    discrepancies.filter((d) => d.status === "discrepancy").map((d) => d.venueId)
  );
  const cleanVenues = data.venues
    .filter((v) => !openDiscrepancyVenueIds.has(v.id))
    .map((v) => ({ id: v.id, name: v.name, referentName: v.referentName }));

  return res.status(200).json({
    edition,
    totalExpectedPieces,
    returnedPieces,
    openDiscrepanciesCount: discrepancies.filter((d) => d.status === "discrepancy").length,
    discrepancies,
    cleanVenues,
  });
}

export async function handleOrgaReturnResolve(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const body = (req.body || {}) as Record<string, unknown>;
  const handoverId = String(body.handoverId || "").trim();
  if (!handoverId) throw new BoHttpError(400, "handoverId requis.", "MISSING_ID");

  const db = getSupabaseAdmin();
  const nowIso = new Date().toISOString();
  const { data, error } = await db
    .from("handovers")
    .update({ status: "resolved", resolved_at: nowIso, resolved_by: ctx.person.id })
    .eq("id", handoverId)
    .select("*")
    .single();
  if (error || !data) throw new BoHttpError(500, "Impossible de marquer l'écart comme réglé.", "RESOLVE_FAILED");

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "orga.return_discrepancy_resolved",
    entityType: "handovers",
    entityId: handoverId,
    payload: {},
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, handover: data });
}

export async function handleOrgaReturnsSendReport(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEditionForEquipment();
  const body = (req.body || {}) as Record<string, unknown>;
  const meta = (edition.order_form_meta || DEFAULT_ORDER_FORM_META) as { recipientEmail?: string; organizationName?: string };
  const recipientEmail = String(body.recipientEmail || meta.recipientEmail || DEFAULT_ORDER_FORM_META.recipientEmail).trim();
  const comment = String(body.comment || "").trim();

  const db = getSupabaseAdmin();
  const { data: openRows } = await db
    .from("handovers")
    .select("discrepancy_type, discrepancy_note")
    .eq("edition_id", edition.id)
    .eq("status", "discrepancy");

  const openList = (openRows ?? [])
    .map((r) => `- [${r.discrepancy_type || "écart"}] ${r.discrepancy_note || "(sans détail)"}`)
    .join("\n");

  const textBody = `Bonjour,\n\nVoici le bilan de restitution du matériel pour 1 Hall 1 Artiste ${edition.year}.\n\n${
    openList ? `Écarts signalés :\n${openList}` : "Aucun écart signalé : tout le matériel est prêt pour la reprise."
  }${comment ? `\n\nCommentaire : ${comment}` : ""}\n\nBien cordialement,\n${meta.organizationName || "Collectif Île Feydeau"}`;

  const mailRes = await sendTransactionalEmail({
    to: recipientEmail,
    subject: `BILAN RESTITUTION MATERIEL_1HALL1ARTISTE_${edition.year}`,
    text: textBody,
    html: `<pre>${textBody}</pre>`,
  });

  if (!mailRes.ok) {
    throw new BoHttpError(502, `Envoi du bilan échoué : ${mailRes.error || "erreur"}`, "REPORT_EMAIL_FAILED");
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "orga.returns_report_sent",
    entityType: "editions",
    entityId: String(edition.id),
    payload: { recipientEmail, openDiscrepancies: (openRows ?? []).length, simulated: Boolean(mailRes.skipped) },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, simulated: Boolean(mailRes.skipped) });
}
