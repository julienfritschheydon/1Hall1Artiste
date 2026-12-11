// Routeur multiplexé du back-office 2027 (1 Hall 1 Artiste).
// Respecte le budget de 12 fonctions serverless Vercel Hobby (vercelFunctionBudget.test.ts).
// Toutes les actions sont routées via `?action=...` vers les handlers dans `api/_bo/`.

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { alertApiError } from "./_alert-email.js";
import {
  handleApplicationGet,
  handleApplicationSave,
  handlePhotoUpload,
} from "./_bo/applicationHandlers.js";
import {
  handleAuthMe,
  handleEditionPublic,
  handleEmailRecovery,
  handleLogout,
  handleRequestCode,
  handleVerifyCode,
} from "./_bo/authHandlers.js";
import { BoHttpError } from "./_bo/types.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  const action = String(Array.isArray(req.query.action) ? req.query.action[0] : req.query.action || "").trim();

  try {
    switch (action) {
      case "edition-public":
        return await handleEditionPublic(req, res);
      case "auth-request-code":
        return await handleRequestCode(req, res);
      case "auth-verify-code":
        return await handleVerifyCode(req, res);
      case "auth-me":
        return await handleAuthMe(req, res);
      case "auth-logout":
        return await handleLogout(req, res);
      case "auth-email-recovery":
        return await handleEmailRecovery(req, res);
      case "application-get":
        return await handleApplicationGet(req, res);
      case "application-save":
        return await handleApplicationSave(req, res);
      case "application-photo-upload":
        return await handlePhotoUpload(req, res);
      default:
        return res.status(404).json({ error: "Action inconnue", code: "UNKNOWN_ACTION" });
    }
  } catch (err) {
    if (err instanceof BoHttpError) {
      return res.status(err.status).json({ error: err.message, code: err.code });
    }
    console.error(`[bo] Erreur inattendue (${action}):`, err);
    await alertApiError({ route: "bo", action, error: err, req });
    return res.status(500).json({ error: "Une erreur est survenue.", code: "INTERNAL_ERROR" });
  }
}
