// L4.4 — Endpoints bon de commande Ville de Nantes :
// - orga-order-meta-save : enregistrer l'en-tête officiel du formulaire (réutilisé d'une année sur l'autre)
// - orga-order-pdf : télécharger le PDF officiel (Point 1, Point 2, ou les 2 + annexe)
// - orga-order-send : envoyer le PDF par e-mail à la Ville via Resend et horodater orders.sent_at

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { clientIp } from "../_admin.js";
import { writeAuditLog } from "./audit.js";
import { resolveAuthContext } from "./auth.js";
import { getSupabaseAdmin } from "./db.js";
import { getActiveEditionForEquipment, loadEquipmentSnapshotData } from "./equipmentHandlers.js";
import { sendTransactionalEmail } from "./mailer.js";
import {
  buildCityOrderPdf,
  buildOrderFilename,
  DEFAULT_ORDER_FORM_META,
  type OrderFormMeta,
} from "./orderPdf.js";
import { requireRole } from "./permissions.js";
import { BoHttpError } from "./types.js";

function mergeOrderFormMeta(raw: unknown): OrderFormMeta {
  const src = (raw && typeof raw === "object" ? raw : {}) as Partial<OrderFormMeta>;
  return {
    ...DEFAULT_ORDER_FORM_META,
    ...src,
    deliveryPoints: {
      ...DEFAULT_ORDER_FORM_META.deliveryPoints,
      ...(src.deliveryPoints || {}),
    },
  };
}

export async function handleOrgaOrderMetaSave(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEditionForEquipment();
  const body = (req.body || {}) as { meta?: Partial<OrderFormMeta> };

  const merged = mergeOrderFormMeta({
    ...(edition.order_form_meta || {}),
    ...(body.meta || {}),
  });

  const db = getSupabaseAdmin();
  const { error } = await db
    .from("editions")
    .update({ order_form_meta: merged })
    .eq("id", edition.id);

  if (error) {
    throw new BoHttpError(
      500,
      "Impossible d'enregistrer les infos du formulaire (vérifiez la migration 0002).",
      "ORDER_META_SAVE_FAILED"
    );
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "orga.order_meta_saved",
    entityType: "editions",
    entityId: String(edition.id),
    payload: { recipientEmail: merged.recipientEmail },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, meta: merged });
}

export async function handleOrgaOrderPdf(req: VercelRequest, res: VercelResponse) {
  requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEditionForEquipment();
  const data = await loadEquipmentSnapshotData(String(edition.id));

  const pointFilter = String(
    Array.isArray(req.query.point) ? req.query.point[0] : req.query.point || "all"
  ).trim();
  const meta = mergeOrderFormMeta(edition.order_form_meta);

  const pdfBytes = await buildCityOrderPdf({
    edition: {
      year: Number(edition.year),
      label: String(edition.label),
      delivery_date: edition.delivery_date ? String(edition.delivery_date) : null,
      festival_day1_date: edition.festival_day1_date ? String(edition.festival_day1_date) : null,
      festival_day2_date: edition.festival_day2_date ? String(edition.festival_day2_date) : null,
      return_date: edition.return_date ? String(edition.return_date) : null,
    },
    meta,
    catalog: data.catalog,
    deliveryPoints: data.matrix.deliveryPoints,
    pointFilter,
  });

  const filename = buildOrderFilename(meta.eventName, edition.festival_day1_date, pointFilter);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  return res.status(200).send(Buffer.from(pdfBytes));
}

export async function handleOrgaOrderSend(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEditionForEquipment();
  const data = await loadEquipmentSnapshotData(String(edition.id));

  const body = (req.body || {}) as Record<string, unknown>;
  const meta = mergeOrderFormMeta(edition.order_form_meta);
  const recipientEmail = String(body.recipientEmail || meta.recipientEmail || "").trim();
  if (!recipientEmail || !recipientEmail.includes("@")) {
    throw new BoHttpError(400, "Adresse e-mail destinataire Ville invalide.", "INVALID_RECIPIENT");
  }

  const pdfBytes = await buildCityOrderPdf({
    edition: {
      year: Number(edition.year),
      label: String(edition.label),
      delivery_date: edition.delivery_date ? String(edition.delivery_date) : null,
      festival_day1_date: edition.festival_day1_date ? String(edition.festival_day1_date) : null,
      festival_day2_date: edition.festival_day2_date ? String(edition.festival_day2_date) : null,
      return_date: edition.return_date ? String(edition.return_date) : null,
    },
    meta,
    catalog: data.catalog,
    deliveryPoints: data.matrix.deliveryPoints,
    pointFilter: "all",
  });

  const filename = buildOrderFilename(meta.eventName, edition.festival_day1_date, "all");
  const subject = filename.replace(/\.pdf$/i, "");

  const summaryLines = data.catalog
    .filter((c) => (data.matrix.grandTotals[c.code] || 0) > 0)
    .map((c) => `- ${c.city_ref ? `[${c.city_ref}] ` : ""}${c.label} : ${data.matrix.grandTotals[c.code]}`)
    .join("\n");

  const mailRes = await sendTransactionalEmail({
    to: recipientEmail,
    subject,
    replyTo: meta.delegateEmail || meta.responsibleEmail || undefined,
    text: `Bonjour,\n\nVeuillez trouver ci-joint la demande de prêt de matériel (hors électricité) pour ${meta.eventName} ${edition.year} (${data.matrix.deliveryPoints.length} point(s) de livraison).\n\nRécapitulatif total :\n${summaryLines}\n\nBien cordialement,\n${meta.organizationName}`,
    html: `<p>Bonjour,</p><p>Veuillez trouver ci-joint la demande de prêt de matériel (hors électricité) pour <strong>${meta.eventName} ${edition.year}</strong> (${data.matrix.deliveryPoints.length} point(s) de livraison).</p><pre>${summaryLines}</pre><p>Bien cordialement,<br/>${meta.organizationName}</p>`,
    attachments: [
      {
        filename,
        content: Buffer.from(pdfBytes).toString("base64"),
      },
    ],
  });

  if (!mailRes.ok) {
    throw new BoHttpError(502, `Envoi e-mail échoué : ${mailRes.error || "erreur"}`, "ORDER_EMAIL_FAILED");
  }

  const db = getSupabaseAdmin();
  const nowIso = new Date().toISOString();
  const { data: order, error } = await db
    .from("orders")
    .upsert(
      {
        edition_id: edition.id,
        status: "sent",
        recipient_email: recipientEmail,
        sent_at: nowIso,
        sent_by: ctx.person.id,
        snapshot: {
          deliveryPoints: data.matrix.deliveryPoints,
          grandTotals: data.matrix.grandTotals,
          arbitration: data.arbitration.lines,
          filename,
        },
      },
      { onConflict: "edition_id" }
    )
    .select("*")
    .single();

  if (error || !order) throw new BoHttpError(500, "Enregistrement de l'envoi impossible.", "ORDER_UPDATE_FAILED");

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "orga.equipment_order_sent",
    entityType: "orders",
    entityId: String(order.id),
    payload: { recipientEmail, filename, simulated: Boolean(mailRes.skipped) },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({
    ok: true,
    order,
    filename,
    simulated: Boolean(mailRes.skipped),
  });
}
