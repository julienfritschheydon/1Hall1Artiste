// Handlers serveur pour l'authentification sans mot de passe (L1.1) :
// - edition-public : métadonnées publiques de l'édition active (dates de clôture, etc.)
// - auth-request-code : envoi d'un code OTP à 6 chiffres (TTL 15 min, cooldown 45 s)
// - auth-verify-code : vérification du code + création de session longue (180 j)
// - auth-me : lecture de la session courante + fiches artistes + édition active
// - auth-logout : révocation de la session courante
// - auth-email-recovery : demande « Je n'ai plus accès à cet e-mail »

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { clientIp } from "../_admin.js";
import { writeAuditLog } from "./audit.js";
import {
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_MINUTES,
  SESSION_TTL_DAYS,
  buildClearSessionCookie,
  buildSessionCookie,
  generateOtpCode,
  generateSessionToken,
  hashOtpCode,
  hashSessionToken,
  isValidEmail,
  normalizeEmail,
  resolveAuthContext,
  verifyHashConstantTime,
} from "./auth.js";
import { getSupabaseAdmin, isSupabaseConfigured } from "./db.js";
import { sendTransactionalEmail } from "./mailer.js";
import { BoHttpError } from "./types.js";

// Rate limit mémoire par IP (complète le cooldown 45s en base par e-mail)
const ipAttempts = new Map<string, { count: number; resetAt: number }>();
const IP_WINDOW_MS = 60_000;
const IP_MAX_REQUESTS = 15;

function checkIpRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    ipAttempts.set(ip, { count: 1, resetAt: now + IP_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > IP_MAX_REQUESTS;
}

function escapeHtml(value: string): string {
  return String(value ?? "").replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] || c)
  );
}

async function fetchActiveEdition() {
  if (!isSupabaseConfigured()) return null;
  const db = getSupabaseAdmin();
  const { data } = await db
    .from("editions")
    .select(
      "id, year, label, status, applications_open_at, applications_close_at, results_announcement_at, festival_day1_date, festival_day2_date"
    )
    .neq("status", "archived")
    .order("year", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

async function fetchPersonProfiles(profileIds: string[]) {
  if (profileIds.length === 0) return [];
  const db = getSupabaseAdmin();
  const { data } = await db
    .from("artist_profiles")
    .select(
      "id, slug, display_name, proposition_type, discipline, presentation, photo_path, photo_credit, website, instagram, facebook, past_editions"
    )
    .in("id", profileIds)
    .order("display_name", { ascending: true });
  return data ?? [];
}

async function fetchEditionApplications(editionId: string | null, profileIds: string[]) {
  if (!editionId || profileIds.length === 0) return [];
  const db = getSupabaseAdmin();
  const { data } = await db
    .from("applications")
    .select("id, artist_profile_id, status, submitted_at, updated_at")
    .eq("edition_id", editionId)
    .in("artist_profile_id", profileIds);
  return data ?? [];
}

export async function handleEditionPublic(_req: VercelRequest, res: VercelResponse) {
  const edition = await fetchActiveEdition();
  return res.status(200).json({ edition });
}

export async function handleRequestCode(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }

  const ip = clientIp(req);
  if (checkIpRateLimit(ip)) {
    throw new BoHttpError(429, "Trop de demandes. Réessayez dans une minute.", "RATE_LIMITED");
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const rawEmail = String(body.email || "");
  if (!isValidEmail(rawEmail)) {
    throw new BoHttpError(400, "Adresse e-mail invalide.", "INVALID_EMAIL");
  }
  const emailNorm = normalizeEmail(rawEmail);
  const db = getSupabaseAdmin();

  // Cooldown 45 s par e-mail (évite le spam et correspond au compteur de V4-Code)
  const { data: recentCode } = await db
    .from("login_codes")
    .select("created_at")
    .eq("email_normalized", emailNorm)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (recentCode?.created_at) {
    const elapsedSec = Math.floor((Date.now() - new Date(recentCode.created_at).getTime()) / 1000);
    if (elapsedSec < OTP_RESEND_COOLDOWN_SECONDS) {
      const wait = Math.max(1, OTP_RESEND_COOLDOWN_SECONDS - elapsedSec);
      return res.status(429).json({
        error: `Un code vient d'être envoyé. Patientez ${wait} s avant d'en demander un autre.`,
        code: "OTP_COOLDOWN",
        retryAfterSeconds: wait,
      });
    }
  }

  const code = generateOtpCode();
  const codeHash = hashOtpCode(emailNorm, code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60_000).toISOString();

  const { error: insertErr } = await db.from("login_codes").insert({
    email_normalized: emailNorm,
    code_hash: codeHash,
    expires_at: expiresAt,
    max_attempts: OTP_MAX_ATTEMPTS,
    requested_ip: ip,
  });

  if (insertErr) {
    throw new BoHttpError(500, "Impossible de créer le code de connexion.", "OTP_INSERT_FAILED");
  }

  const mailResult = await sendTransactionalEmail({
    to: emailNorm,
    subject: `${code} — Votre code de connexion 1 Hall 1 Artiste`,
    text: `Bonjour,\n\nVoici votre code de connexion à 1 Hall 1 Artiste : ${code}\n\nCe code est valable ${OTP_TTL_MINUTES} minutes. Vous resterez connecté·e sur votre appareil.\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez simplement ce message.\n\nCollectif Île Feydeau`,
    html: `<div style="font-family:sans-serif;font-size:16px;line-height:1.5;color:#1a2138;max-width:480px">
      <p>Bonjour,</p>
      <p>Voici votre code de connexion à <strong>1 Hall 1 Artiste</strong> :</p>
      <p style="font-size:32px;font-weight:700;letter-spacing:6px;background:#fbf7ec;border:1px solid #ece6d6;border-radius:12px;padding:16px;text-align:center;color:#1a2138">${code}</p>
      <p style="font-size:14px;color:#5b6478">Ce code est valable ${OTP_TTL_MINUTES} minutes. Vous resterez connecté·e sur votre téléphone.</p>
      <p style="font-size:13px;color:#5b6478;margin-top:24px">Collectif Île Feydeau</p>
    </div>`,
  });

  if (!mailResult.ok) {
    throw new BoHttpError(502, "L'envoi de l'e-mail a échoué. Réessayez dans un instant.", "MAIL_SEND_FAILED");
  }

  await writeAuditLog({
    actorPersonId: null,
    action: "auth.otp_requested",
    entityType: "login_codes",
    entityId: emailNorm,
    payload: { skippedMail: Boolean(mailResult.skipped) },
    ipAddress: ip,
  });

  return res.status(200).json({
    ok: true,
    cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    expiresInMinutes: OTP_TTL_MINUTES,
    // En dev local sans clé Resend, renvoie le code uniquement hors production pour faciliter les tests
    ...(mailResult.skipped && process.env.NODE_ENV !== "production" && !process.env.VERCEL
      ? { devCode: code }
      : {}),
  });
}

export async function handleVerifyCode(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }

  const ip = clientIp(req);
  if (checkIpRateLimit(ip)) {
    throw new BoHttpError(429, "Trop de tentatives. Réessayez dans une minute.", "RATE_LIMITED");
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const rawEmail = String(body.email || "");
  const rawCode = String(body.code || "").replace(/\s+/g, "");

  if (!isValidEmail(rawEmail)) {
    throw new BoHttpError(400, "Adresse e-mail invalide.", "INVALID_EMAIL");
  }
  if (!/^\d{6}$/.test(rawCode)) {
    throw new BoHttpError(400, "Le code doit contenir 6 chiffres.", "INVALID_CODE_FORMAT");
  }

  const emailNorm = normalizeEmail(rawEmail);
  const db = getSupabaseAdmin();

  const { data: codeRow, error: fetchErr } = await db
    .from("login_codes")
    .select("id, code_hash, expires_at, attempts, max_attempts, consumed_at")
    .eq("email_normalized", emailNorm)
    .is("consumed_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (fetchErr || !codeRow) {
    throw new BoHttpError(400, "Code invalide ou expiré. Demandez un nouveau code.", "OTP_NOT_FOUND");
  }

  if (new Date(codeRow.expires_at).getTime() <= Date.now()) {
    throw new BoHttpError(400, "Ce code a expiré. Demandez un nouveau code.", "OTP_EXPIRED");
  }

  if (codeRow.attempts >= codeRow.max_attempts) {
    throw new BoHttpError(429, "Trop d'essais erronés. Demandez un nouveau code.", "OTP_MAX_ATTEMPTS");
  }

  const candidateHash = hashOtpCode(emailNorm, rawCode);
  const valid = verifyHashConstantTime(codeRow.code_hash, candidateHash);

  if (!valid) {
    await db
      .from("login_codes")
      .update({ attempts: codeRow.attempts + 1 })
      .eq("id", codeRow.id);
    const remaining = Math.max(0, codeRow.max_attempts - (codeRow.attempts + 1));
    throw new BoHttpError(
      400,
      remaining > 0
        ? `Code incorrect. Il reste ${remaining} essai${remaining > 1 ? "s" : ""}.`
        : "Trop d'essais erronés. Demandez un nouveau code.",
      "OTP_INVALID"
    );
  }

  // Consommer le code immédiatement
  await db
    .from("login_codes")
    .update({ consumed_at: new Date().toISOString(), attempts: codeRow.attempts + 1 })
    .eq("id", codeRow.id);

  // Trouver ou créer le compte `people`
  let { data: person } = await db
    .from("people")
    .select("id, email, email_normalized, full_name, phone, roles, preferred_channel, last_login_at")
    .eq("email_normalized", emailNorm)
    .maybeSingle();

  const nowIso = new Date().toISOString();
  if (!person) {
    const { data: created, error: createErr } = await db
      .from("people")
      .insert({
        email: emailNorm,
        roles: ["artist"],
        last_login_at: nowIso,
      })
      .select("id, email, email_normalized, full_name, phone, roles, preferred_channel, last_login_at")
      .single();
    if (createErr || !created) {
      throw new BoHttpError(500, "Impossible de créer le compte.", "ACCOUNT_CREATE_FAILED");
    }
    person = created;
  } else {
    await db.from("people").update({ last_login_at: nowIso }).eq("id", person.id);
    person.last_login_at = nowIso;
  }

  // Créer une session longue (180 jours)
  const rawSessionToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawSessionToken);
  const sessionExpiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86_400_000).toISOString();
  const userAgent = String(req.headers["user-agent"] || "").slice(0, 300);

  const { error: sessErr } = await db.from("sessions").insert({
    person_id: person.id,
    token_hash: tokenHash,
    user_agent: userAgent,
    expires_at: sessionExpiresAt,
  });

  if (sessErr) {
    throw new BoHttpError(500, "Impossible d'ouvrir la session.", "SESSION_CREATE_FAILED");
  }

  res.setHeader("Set-Cookie", buildSessionCookie(rawSessionToken));

  const { data: memberships } = await db
    .from("artist_profile_members")
    .select("artist_profile_id")
    .eq("person_id", person.id);
  const profileIds = (memberships ?? []).map((m) => String(m.artist_profile_id));
  const [artistProfiles, edition] = await Promise.all([
    fetchPersonProfiles(profileIds),
    fetchActiveEdition(),
  ]);
  const applications = await fetchEditionApplications(edition?.id ?? null, profileIds);

  await writeAuditLog({
    actorPersonId: person.id,
    action: "auth.login_success",
    entityType: "people",
    entityId: person.id,
    payload: { profileCount: artistProfiles.length },
    ipAddress: ip,
  });

  return res.status(200).json({
    ok: true,
    person,
    artistProfiles,
    applications,
    edition,
  });
}

export async function handleAuthMe(req: VercelRequest, res: VercelResponse) {
  const ctx = await resolveAuthContext(req);
  const edition = await fetchActiveEdition();

  if (!ctx) {
    return res.status(200).json({ authenticated: false, edition });
  }

  const [artistProfiles, applications] = await Promise.all([
    fetchPersonProfiles(ctx.artistProfileIds),
    fetchEditionApplications(edition?.id ?? null, ctx.artistProfileIds),
  ]);
  return res.status(200).json({
    authenticated: true,
    person: ctx.person,
    artistProfiles,
    applications,
    referentVenueIds: ctx.referentVenueIds,
    assignedVenueIds: ctx.assignedVenueIds,
    edition,
  });
}

export async function handleLogout(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }
  const ctx = await resolveAuthContext(req);
  if (ctx) {
    const db = getSupabaseAdmin();
    await db
      .from("sessions")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", ctx.sessionId);
    await writeAuditLog({
      actorPersonId: ctx.person.id,
      action: "auth.logout",
      entityType: "sessions",
      entityId: ctx.sessionId,
      ipAddress: clientIp(req),
    });
  }
  res.setHeader("Set-Cookie", buildClearSessionCookie());
  return res.status(200).json({ ok: true });
}

export async function handleEmailRecovery(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }

  const ip = clientIp(req);
  if (checkIpRateLimit(ip)) {
    throw new BoHttpError(429, "Trop de demandes. Réessayez dans une minute.", "RATE_LIMITED");
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const oldEmail = normalizeEmail(String(body.oldEmail || ""));
  const newEmail = normalizeEmail(String(body.newEmail || ""));
  const artistName = String(body.artistName || "").trim().slice(0, 140);
  const message = String(body.message || "").trim().slice(0, 1000);

  if (!artistName) {
    throw new BoHttpError(400, "Indiquez votre nom d'artiste ou d'ensemble.", "MISSING_NAME");
  }
  if (!isValidEmail(newEmail)) {
    throw new BoHttpError(400, "Indiquez une nouvelle adresse e-mail valide.", "INVALID_NEW_EMAIL");
  }

  const db = getSupabaseAdmin();
  const { data: created, error } = await db
    .from("email_recovery_requests")
    .insert({
      old_email: oldEmail || "(inconnu)",
      new_email: newEmail,
      artist_name: artistName,
      message,
    })
    .select("id")
    .single();

  if (error || !created) {
    throw new BoHttpError(500, "Impossible d'enregistrer votre demande.", "RECOVERY_INSERT_FAILED");
  }

  const alertTo = process.env.ORGA_ALERT_EMAIL;
  if (alertTo) {
    await sendTransactionalEmail({
      to: alertTo,
      subject: `Changement d'e-mail demandé — ${artistName}`,
      text: `Demande de récupération de compte :\nArtiste : ${artistName}\nAncien e-mail : ${oldEmail || "(inconnu)"}\nNouvel e-mail : ${newEmail}\nMessage : ${message || "—"}`,
      html: `<div style="font-family:sans-serif;font-size:15px;color:#1a2138">
        <p><strong>Demande de changement d'e-mail</strong></p>
        <ul>
          <li><strong>Artiste :</strong> ${escapeHtml(artistName)}</li>
          <li><strong>Ancien e-mail :</strong> ${escapeHtml(oldEmail || "(inconnu)")}</li>
          <li><strong>Nouvel e-mail :</strong> ${escapeHtml(newEmail)}</li>
        </ul>
        ${message ? `<p><strong>Message :</strong> ${escapeHtml(message)}</p>` : ""}
      </div>`,
    });
  }

  await writeAuditLog({
    actorPersonId: null,
    action: "auth.email_recovery_requested",
    entityType: "email_recovery_requests",
    entityId: String(created.id),
    payload: { artistName, oldEmail, newEmail },
    ipAddress: ip,
  });

  return res.status(200).json({ ok: true, id: created.id });
}
