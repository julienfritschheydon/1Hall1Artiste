// Handlers serveur pour la PWA, les abonnements Web Push et les préférences e-mail (L2.3 & L2.4).

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { clientIp } from "../_admin.js";
import { writeAuditLog } from "./audit.js";
import { resolveAuthContext } from "./auth.js";
import { getSupabaseAdmin } from "./db.js";
import { requireAuth } from "./permissions.js";
import { BoHttpError } from "./types.js";

export async function handlePushVapidKey(_req: VercelRequest, res: VercelResponse) {
  const publicKey = process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || "";
  return res.status(200).json({ publicKey: publicKey || null });
}

export async function handlePushSubscribe(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }
  const ctx = requireAuth(await resolveAuthContext(req));
  const body = (req.body || {}) as Record<string, unknown>;
  const endpoint = String(body.endpoint || "").trim();
  const keys = (body.keys || {}) as Record<string, unknown>;
  const p256dh = String(keys.p256dh || body.p256dh || "").trim();
  const auth = String(keys.auth || body.auth || "").trim();

  if (!endpoint.startsWith("https://") || !p256dh || !auth) {
    throw new BoHttpError(400, "Abonnement Web Push incomplet.", "INVALID_SUBSCRIPTION");
  }

  const db = getSupabaseAdmin();
  const userAgent = String(req.headers["user-agent"] || "").slice(0, 300);

  const { error } = await db.from("push_subscriptions").upsert(
    {
      person_id: ctx.person.id,
      endpoint,
      p256dh,
      auth,
      user_agent: userAgent,
    },
    { onConflict: "endpoint" }
  );

  if (error) {
    throw new BoHttpError(500, "Impossible d'enregistrer les notifications.", "PUSH_SAVE_FAILED");
  }

  await db
    .from("people")
    .update({ preferred_channel: "push" })
    .eq("id", ctx.person.id);

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "push.subscribed",
    entityType: "push_subscriptions",
    entityId: ctx.person.id,
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, preferredChannel: "push" });
}

export async function handlePushUnsubscribe(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }
  const ctx = requireAuth(await resolveAuthContext(req));
  const body = (req.body || {}) as Record<string, unknown>;
  const endpoint = String(body.endpoint || "").trim();

  if (!endpoint) {
    throw new BoHttpError(400, "endpoint requis.", "MISSING_ENDPOINT");
  }

  const db = getSupabaseAdmin();
  await db
    .from("push_subscriptions")
    .delete()
    .eq("person_id", ctx.person.id)
    .eq("endpoint", endpoint);

  return res.status(200).json({ ok: true });
}

export async function handlePreferencesUpdate(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }
  const ctx = requireAuth(await resolveAuthContext(req));
  const body = (req.body || {}) as Record<string, unknown>;
  const channel = body.preferredChannel === "email" ? "email" : "push";

  const db = getSupabaseAdmin();
  const { error } = await db
    .from("people")
    .update({ preferred_channel: channel })
    .eq("id", ctx.person.id);

  if (error) {
    throw new BoHttpError(500, "Impossible de mettre à jour vos préférences.", "PREFS_UPDATE_FAILED");
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "preferences.channel_updated",
    entityType: "people",
    entityId: ctx.person.id,
    payload: { preferredChannel: channel },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, preferredChannel: channel });
}
