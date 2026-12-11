// L3.1 — Sélection des candidatures par l'équipe orga (V4-Orga-Selection).
// Règle métier : aucune notification ne part avant « Annoncer les résultats ».

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { clientIp } from "../_admin.js";
import { writeAuditLog } from "./audit.js";
import { resolveAuthContext } from "./auth.js";
import { getSupabaseAdmin } from "./db.js";
import { sendTransactionalEmail } from "./mailer.js";
import { requireRole } from "./permissions.js";
import { BoHttpError } from "./types.js";
import { triggerWorkflowEvent } from "./workflowEngine.js";

const VALID_DECISIONS = new Set(["submitted", "retained", "maybe", "rejected"]);

function escapeHtml(value: string): string {
  return String(value ?? "").replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] || c)
  );
}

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

export async function handleOrgaSelectionList(req: VercelRequest, res: VercelResponse) {
  requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEdition();
  const db = getSupabaseAdmin();

  const { data: apps, error } = await db
    .from("applications")
    .select(
      "id, artist_profile_id, submitted_by_person_id, contact_name, contact_email, contact_phone, proposition_type, discipline, artwork_format, artwork_count, dispositions, desired_neighbor, days_mode, night_storage_needed, night_storage_details, schedule_constraints, message_to_orga, status, internal_note, result_notified_at, submitted_at"
    )
    .eq("edition_id", edition.id)
    .in("status", ["submitted", "retained", "maybe", "rejected"])
    .order("submitted_at", { ascending: true });

  if (error) {
    throw new BoHttpError(500, "Impossible de charger les candidatures.", "SELECTION_LOAD_FAILED");
  }

  const rows = apps ?? [];
  const profileIds = Array.from(new Set(rows.map((r) => String(r.artist_profile_id))));
  let profileById = new Map<string, Record<string, unknown>>();
  if (profileIds.length > 0) {
    const { data: profiles } = await db
      .from("artist_profiles")
      .select("id, display_name, presentation, photo_path, website, instagram, facebook, past_editions")
      .in("id", profileIds);
    profileById = new Map((profiles ?? []).map((p) => [String(p.id), p as Record<string, unknown>]));
  }

  const candidates = rows.map((app) => {
    const prof = profileById.get(String(app.artist_profile_id)) || {};
    return {
      ...app,
      display_name: String(prof.display_name || app.contact_name || "Artiste"),
      presentation: String(prof.presentation || ""),
      photo_path: (prof.photo_path as string | null) ?? null,
      website: String(prof.website || ""),
      instagram: String(prof.instagram || ""),
      facebook: String(prof.facebook || ""),
      past_editions: Array.isArray(prof.past_editions) ? (prof.past_editions as number[]) : [],
    };
  });

  const counts = {
    total: candidates.length,
    toReview: candidates.filter((c) => c.status === "submitted").length,
    retained: candidates.filter((c) => c.status === "retained").length,
    maybe: candidates.filter((c) => c.status === "maybe").length,
    rejected: candidates.filter((c) => c.status === "rejected").length,
    unnotified: candidates.filter(
      (c) => (c.status === "retained" || c.status === "rejected") && !c.result_notified_at
    ).length,
  };

  // Répartition purement déterministe par discipline des retenus
  const disciplineCounts: Record<string, number> = {};
  for (const c of candidates) {
    if (c.status !== "retained") continue;
    const key = c.discipline || c.proposition_type || "Autre";
    disciplineCounts[key] = (disciplineCounts[key] || 0) + 1;
  }

  return res.status(200).json({ edition, counts, disciplineCounts, candidates });
}

export async function handleOrgaSelectionDecide(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const body = (req.body || {}) as Record<string, unknown>;
  const applicationId = String(body.applicationId || "").trim();
  const status = String(body.status || "").trim();
  const internalNote = String(body.internalNote ?? "").trim().slice(0, 1000);

  if (!applicationId || !VALID_DECISIONS.has(status)) {
    throw new BoHttpError(400, "Décision ou candidature invalide.", "INVALID_DECISION");
  }

  const db = getSupabaseAdmin();
  const { data: updated, error } = await db
    .from("applications")
    .update({ status, internal_note: internalNote })
    .eq("id", applicationId)
    .select("id, status, internal_note")
    .single();

  if (error || !updated) {
    throw new BoHttpError(500, "Impossible d'enregistrer la décision.", "DECISION_SAVE_FAILED");
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "orga.selection_decided",
    entityType: "applications",
    entityId: applicationId,
    payload: { status, hasNote: Boolean(internalNote) },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, application: updated });
}

export async function handleOrgaSelectionAnnounce(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEdition();
  const db = getSupabaseAdmin();

  const { data: toNotify, error } = await db
    .from("applications")
    .select(
      "id, artist_profile_id, submitted_by_person_id, contact_name, contact_email, proposition_type, status"
    )
    .eq("edition_id", edition.id)
    .in("status", ["retained", "rejected"])
    .is("result_notified_at", null);

  if (error) {
    throw new BoHttpError(500, "Impossible de lire les résultats à annoncer.", "ANNOUNCE_LOAD_FAILED");
  }

  const siteUrl = process.env.PUBLIC_SITE_URL || "https://www.1hall1artiste.fr";
  const artistUrl = `${siteUrl}/#/artiste`;
  const nowIso = new Date().toISOString();

  let notifiedRetained = 0;
  let notifiedRejected = 0;
  let failed = 0;

  for (const app of toNotify ?? []) {
    const email = String(app.contact_email || "").trim();
    const name = String(app.contact_name || "Bonjour").trim();
    if (!email) continue;

    const isRetained = app.status === "retained";
    const subject = isRetained
      ? `Vous êtes retenu·e pour 1 Hall 1 Artiste ${edition.year} !`
      : `Réponse à votre candidature — 1 Hall 1 Artiste ${edition.year}`;

    const text = isRetained
      ? `Bonjour ${name},\n\nBonne nouvelle : votre proposition est retenue pour l'édition ${edition.year} de 1 Hall 1 Artiste !\n\nConnectez-vous à votre espace pour installer l'appli et recevoir les prochaines étapes (lieu, créneau, matériel) : ${artistUrl}\n\nÀ très vite,\nCollectif Île Feydeau`
      : `Bonjour ${name},\n\nMerci d'avoir candidaté à l'édition ${edition.year} de 1 Hall 1 Artiste. Le nombre de places dans les halls de l'Île Feydeau étant limité, nous ne pouvons malheureusement pas retenir votre proposition cette année.\n\nNous espérons vous retrouver lors d'une prochaine édition.\n\nCollectif Île Feydeau`;

    const html = isRetained
      ? `<div style="font-family:sans-serif;font-size:15px;line-height:1.5;color:#1a2138;max-width:520px">
          <p>Bonjour ${escapeHtml(name)},</p>
          <p><strong>Bonne nouvelle :</strong> votre proposition est retenue pour l'édition ${edition.year} de 1 Hall 1 Artiste !</p>
          <p>Ouvrez votre espace pour installer l'appli sur votre téléphone et suivre les prochaines étapes (lieu, matériel, préparation) :</p>
          <p><a href="${artistUrl}" style="display:inline-block;background:#1a2138;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">Ouvrir mon espace artiste</a></p>
          <p style="font-size:13px;color:#5b6478;margin-top:24px">Collectif Île Feydeau</p>
        </div>`
      : `<div style="font-family:sans-serif;font-size:15px;line-height:1.5;color:#1a2138;max-width:520px">
          <p>Bonjour ${escapeHtml(name)},</p>
          <p>Merci d'avoir candidaté à l'édition ${edition.year} de 1 Hall 1 Artiste. Le nombre de places dans les halls de l'Île Feydeau étant limité, nous ne pouvons malheureusement pas retenir votre proposition cette année.</p>
          <p>Nous espérons vous retrouver lors d'une prochaine édition.</p>
          <p style="font-size:13px;color:#5b6478;margin-top:24px">Collectif Île Feydeau</p>
        </div>`;

    const mail = await sendTransactionalEmail({ to: email, subject, text, html });
    if (mail.ok) {
      await db
        .from("applications")
        .update({ result_notified_at: nowIso })
        .eq("id", app.id);

      if (isRetained) {
        notifiedRetained += 1;
        // Déclenche la tâche « Choisir son créneau » pour les concerts retenus
        if (app.proposition_type === "Concert / musique" && app.submitted_by_person_id) {
          await triggerWorkflowEvent({
            editionId: edition.id,
            eventName: "concert_retained",
            personId: String(app.submitted_by_person_id),
            applicationId: String(app.id),
          });
        }
      } else {
        notifiedRejected += 1;
      }
    } else {
      failed += 1;
    }
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "orga.selection_announced",
    entityType: "editions",
    entityId: edition.id,
    payload: { notifiedRetained, notifiedRejected, failed },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({
    ok: true,
    notifiedRetained,
    notifiedRejected,
    failed,
  });
}
