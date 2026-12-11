// Handlers serveur pour les candidatures 2027 (L1.3 & L1.4) :
// - application-get : charge une fiche artiste + sa candidature de l'édition active
// - application-save : enregistre un brouillon ou soumet la candidature (avec accusé e-mail)
// - application-photo-upload : upload d'une photo carrée vers Supabase Storage (program-media)

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { clientIp } from "../_admin.js";
import { writeAuditLog } from "./audit.js";
import { isValidEmail, resolveAuthContext } from "./auth.js";
import { getSupabaseAdmin } from "./db.js";
import { sendTransactionalEmail } from "./mailer.js";
import { requireArtistProfileAccess, requireAuth } from "./permissions.js";
import { BoHttpError } from "./types.js";

const VALID_PROPOSITION_TYPES = new Set([
  "Exposition",
  "Concert / musique",
  "Danse",
  "Conte / lecture",
  "Atelier",
  "Jeu / parcours",
  "Visite guidée",
  "Autre",
]);

const VALID_DAYS_MODES = new Set(["sat", "sun", "both"]);
const MAX_PRESENTATION_LENGTH = 1200;
const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 Mo

function slugify(value: string): string {
  return (
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70) || "artiste"
  );
}

function cleanStr(v: unknown, max: number): string {
  return String(v ?? "").trim().slice(0, max);
}

function escapeHtml(value: string): string {
  return String(value ?? "").replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] || c)
  );
}

async function getActiveEditionOrThrow() {
  const db = getSupabaseAdmin();
  const { data: edition, error } = await db
    .from("editions")
    .select(
      "id, year, label, status, applications_open_at, applications_close_at, results_announcement_at, festival_day1_date, festival_day2_date"
    )
    .neq("status", "archived")
    .order("year", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !edition) {
    throw new BoHttpError(500, "Aucune édition active n'est configurée.", "EDITION_NOT_FOUND");
  }
  return edition;
}

export async function handleApplicationGet(req: VercelRequest, res: VercelResponse) {
  const ctx = requireAuth(await resolveAuthContext(req));
  const profileId = String(
    Array.isArray(req.query.profileId) ? req.query.profileId[0] : req.query.profileId || ""
  ).trim();

  const edition = await getActiveEditionOrThrow();
  if (!profileId) {
    return res.status(200).json({ edition, profile: null, application: null });
  }

  requireArtistProfileAccess(ctx, profileId);
  const db = getSupabaseAdmin();

  const [{ data: profile }, { data: application }] = await Promise.all([
    db
      .from("artist_profiles")
      .select(
        "id, slug, display_name, proposition_type, discipline, presentation, photo_path, photo_credit, website, instagram, facebook, past_editions"
      )
      .eq("id", profileId)
      .maybeSingle(),
    db
      .from("applications")
      .select("*")
      .eq("edition_id", edition.id)
      .eq("artist_profile_id", profileId)
      .maybeSingle(),
  ]);

  if (!profile) {
    throw new BoHttpError(404, "Fiche artiste introuvable.", "PROFILE_NOT_FOUND");
  }

  return res.status(200).json({ edition, profile, application: application ?? null });
}

export async function handleApplicationSave(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }

  const ctx = requireAuth(await resolveAuthContext(req));
  const edition = await getActiveEditionOrThrow();
  const body = (req.body || {}) as Record<string, unknown>;
  const mode = body.mode === "submit" ? "submit" : "draft";

  // Vérification de la date limite de candidature (réglable dans `editions`)
  if (
    mode === "submit" &&
    edition.applications_close_at &&
    Date.now() > new Date(edition.applications_close_at).getTime()
  ) {
    throw new BoHttpError(
      403,
      "La date limite de candidature est dépassée.",
      "APPLICATIONS_CLOSED"
    );
  }

  const requestedProfileId = body.profileId ? String(body.profileId).trim() : null;
  if (requestedProfileId) {
    requireArtistProfileAccess(ctx, requestedProfileId);
  }

  // Extraction & nettoyage des champs
  const propositionTypeRaw = cleanStr(body.propositionType || "Exposition", 60);
  const propositionType = VALID_PROPOSITION_TYPES.has(propositionTypeRaw)
    ? propositionTypeRaw
    : "Exposition";
  const displayName = cleanStr(body.displayName, 140);
  const contactName = cleanStr(body.contactName, 140);
  const contactEmail = cleanStr(body.contactEmail || ctx.person.email, 254);
  const contactPhone = cleanStr(body.contactPhone, 40);
  const discipline = cleanStr(body.discipline, 100);
  const presentation = cleanStr(body.presentation, MAX_PRESENTATION_LENGTH);
  const photoPath = body.photoPath ? cleanStr(body.photoPath, 500) : null;
  const photoCredit = cleanStr(body.photoCredit, 140);
  const website = cleanStr(body.website, 300);
  const instagram = cleanStr(body.instagram, 200);
  const facebook = cleanStr(body.facebook, 200);

  const artworkFormat = cleanStr(body.artworkFormat, 160);
  const artworkCountRaw = body.artworkCount;
  const artworkCount =
    artworkCountRaw === null || artworkCountRaw === undefined || artworkCountRaw === ""
      ? null
      : Math.max(0, Math.min(500, Math.round(Number(artworkCountRaw) || 0)));
  const dispositions = Array.isArray(body.dispositions)
    ? body.dispositions.map((d) => cleanStr(d, 60)).filter(Boolean).slice(0, 12)
    : [];
  const desiredNeighbor = cleanStr(body.desiredNeighbor, 160);

  const daysModeRaw = cleanStr(body.daysMode || "both", 10);
  const daysMode = VALID_DAYS_MODES.has(daysModeRaw) ? daysModeRaw : "both";
  const nightStorageNeeded = daysMode === "both" ? Boolean(body.nightStorageNeeded) : false;
  const nightStorageDetails = nightStorageNeeded ? cleanStr(body.nightStorageDetails, 500) : "";
  const scheduleConstraints = cleanStr(body.scheduleConstraints, 300);
  const messageToOrga = cleanStr(body.messageToOrga, 1000);

  // Validation stricte uniquement lors de la soumission finale
  if (mode === "submit") {
    if (!displayName) {
      throw new BoHttpError(400, "Le nom affiché dans le programme est requis.", "VALIDATION_ERROR");
    }
    if (!contactName) {
      throw new BoHttpError(400, "La personne à contacter est requise.", "VALIDATION_ERROR");
    }
    if (!isValidEmail(contactEmail)) {
      throw new BoHttpError(400, "L'adresse e-mail de contact est invalide.", "VALIDATION_ERROR");
    }
    if (!contactPhone) {
      throw new BoHttpError(400, "Le numéro de téléphone est requis.", "VALIDATION_ERROR");
    }
    if (!discipline) {
      throw new BoHttpError(400, "La discipline est requise.", "VALIDATION_ERROR");
    }
    if (!presentation) {
      throw new BoHttpError(400, "La présentation pour le programme est requise.", "VALIDATION_ERROR");
    }
    if (propositionType === "Exposition" && dispositions.length === 0) {
      throw new BoHttpError(400, "Choisissez au moins un type de disposition.", "VALIDATION_ERROR");
    }
  }

  const db = getSupabaseAdmin();
  let profileId = requestedProfileId;

  // 1. Créer ou mettre à jour `artist_profiles`
  if (!profileId) {
    const baseSlug = slugify(displayName || contactName || ctx.person.email.split("@")[0]);
    const uniqueSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
    const { data: createdProfile, error: profErr } = await db
      .from("artist_profiles")
      .insert({
        slug: uniqueSlug,
        display_name: displayName || contactName || "Nouvelle fiche",
        proposition_type: propositionType,
        discipline,
        presentation,
        photo_path: photoPath,
        photo_credit: photoCredit,
        website,
        instagram,
        facebook,
      })
      .select("id")
      .single();

    if (profErr || !createdProfile) {
      throw new BoHttpError(500, "Impossible de créer la fiche artiste.", "PROFILE_CREATE_FAILED");
    }
    profileId = String(createdProfile.id);

    await db.from("artist_profile_members").insert({
      artist_profile_id: profileId,
      person_id: ctx.person.id,
      is_primary: true,
    });
  } else {
    const updatePayload: Record<string, unknown> = {
      proposition_type: propositionType,
      discipline,
      presentation,
      photo_credit: photoCredit,
      website,
      instagram,
      facebook,
    };
    if (displayName) updatePayload.display_name = displayName;
    if (photoPath !== null) updatePayload.photo_path = photoPath;

    const { error: updErr } = await db
      .from("artist_profiles")
      .update(updatePayload)
      .eq("id", profileId);

    if (updErr) {
      throw new BoHttpError(500, "Impossible de mettre à jour la fiche artiste.", "PROFILE_UPDATE_FAILED");
    }
  }

  // 2. Mettre à jour les coordonnées sur `people` si renseignées
  if (contactName || contactPhone) {
    const personPatch: Record<string, string> = {};
    if (contactName) personPatch.full_name = contactName;
    if (contactPhone) personPatch.phone = contactPhone;
    await db.from("people").update(personPatch).eq("id", ctx.person.id);
  }

  // 3. Vérifier si une candidature existe déjà pour cette édition
  const { data: existingApp } = await db
    .from("applications")
    .select("id, status, submitted_at")
    .eq("edition_id", edition.id)
    .eq("artist_profile_id", profileId)
    .maybeSingle();

  const nowIso = new Date().toISOString();
  const nextStatus =
    mode === "submit"
      ? existingApp?.status && ["retained", "maybe", "rejected"].includes(existingApp.status)
        ? existingApp.status
        : "submitted"
      : existingApp?.status || "draft";

  const appRow = {
    edition_id: edition.id,
    artist_profile_id: profileId,
    submitted_by_person_id: ctx.person.id,
    contact_name: contactName,
    contact_email: contactEmail,
    contact_phone: contactPhone,
    proposition_type: propositionType,
    discipline,
    artwork_format: artworkFormat,
    artwork_count: artworkCount,
    dispositions,
    desired_neighbor: desiredNeighbor,
    days_mode: daysMode,
    night_storage_needed: nightStorageNeeded,
    night_storage_details: nightStorageDetails,
    schedule_constraints: scheduleConstraints,
    message_to_orga: messageToOrga,
    status: nextStatus,
    submitted_at: mode === "submit" ? existingApp?.submitted_at || nowIso : existingApp?.submitted_at || null,
  };

  const { data: savedApp, error: appErr } = await db
    .from("applications")
    .upsert(appRow, { onConflict: "edition_id,artist_profile_id" })
    .select("*")
    .single();

  if (appErr || !savedApp) {
    throw new BoHttpError(500, "Impossible d'enregistrer la candidature.", "APPLICATION_SAVE_FAILED");
  }

  // 4. Accusé de réception e-mail lors de la première soumission (L1.4)
  if (mode === "submit" && !existingApp?.submitted_at) {
    const closeDateStr = edition.applications_close_at
      ? new Date(edition.applications_close_at).toLocaleDateString("fr-FR", {
          day: "numeric",
          month: "long",
          timeZone: "Europe/Paris",
        })
      : "la date de clôture";

    await sendTransactionalEmail({
      to: contactEmail,
      subject: `Candidature ${edition.year} bien reçue — 1 Hall 1 Artiste`,
      text: `Bonjour ${contactName},\n\nVotre candidature pour ${displayName} (${propositionType}${discipline ? ` · ${discipline}` : ""}) est bien enregistrée pour l'édition ${edition.year}.\n\nVous pouvez la modifier jusqu'au ${closeDateStr} depuis votre espace artiste.\n\nLa réponse de l'équipe vous sera envoyée fin mars.\n\nCollectif Île Feydeau`,
      html: `<div style="font-family:sans-serif;font-size:15px;line-height:1.5;color:#1a2138;max-width:520px">
        <p>Bonjour ${escapeHtml(contactName)},</p>
        <p>Votre candidature pour <strong>${escapeHtml(displayName)}</strong> (${escapeHtml(propositionType)}${discipline ? ` · ${escapeHtml(discipline)}` : ""}) est bien enregistrée pour l'édition ${edition.year}.</p>
        <p>Vous pouvez la modifier jusqu'au <strong>${escapeHtml(closeDateStr)}</strong> depuis votre espace artiste.</p>
        <p>La réponse de l'équipe vous sera envoyée fin mars.</p>
        <p style="font-size:13px;color:#5b6478;margin-top:24px">Collectif Île Feydeau</p>
      </div>`,
    });
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: mode === "submit" ? "application.submitted" : "application.draft_saved",
    entityType: "applications",
    entityId: String(savedApp.id),
    payload: { profileId, status: savedApp.status },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({
    ok: true,
    profileId,
    application: savedApp,
  });
}

export async function handlePhotoUpload(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }

  const ctx = requireAuth(await resolveAuthContext(req));
  const body = (req.body || {}) as Record<string, unknown>;
  const dataUrl = String(body.dataUrl || "");

  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new BoHttpError(400, "Format d'image non reconnu (JPEG, PNG ou WebP attendu).", "INVALID_IMAGE");
  }

  const ext = match[1] === "jpeg" ? "jpg" : match[1];
  const contentType = `image/${match[1] === "jpg" ? "jpeg" : match[1]}`;
  const buffer = Buffer.from(match[2], "base64");

  if (buffer.length > MAX_PHOTO_BYTES) {
    throw new BoHttpError(400, "L'image dépasse 2 Mo après compression.", "IMAGE_TOO_LARGE");
  }

  const storagePath = `artists/${ctx.person.id}/${Date.now()}.${ext}`;
  const db = getSupabaseAdmin();

  const { error: uploadErr } = await db.storage
    .from("program-media")
    .upload(storagePath, buffer, {
      contentType,
      upsert: true,
    });

  if (uploadErr) {
    throw new BoHttpError(500, "L'envoi de la photo a échoué.", "STORAGE_UPLOAD_FAILED");
  }

  const { data: pub } = db.storage.from("program-media").getPublicUrl(storagePath);

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "application.photo_uploaded",
    entityType: "storage",
    entityId: storagePath,
    payload: { bytes: buffer.length },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({
    ok: true,
    photoPath: pub.publicUrl,
  });
}
