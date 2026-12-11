// Primitives d'authentification sans mot de passe (OTP 6 chiffres + sessions longues).
// Conforme à PLAN-2027 §3 & L1.1 : code à 6 chiffres valable 15 min, session longue.

import type { VercelRequest } from "@vercel/node";
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto";
import { getSupabaseAdmin } from "./db.js";
import { BoHttpError, type AuthContext, type PersonRecord } from "./types.js";

export const BO_SESSION_COOKIE = "bo_session";
export const OTP_TTL_MINUTES = 15;
export const OTP_RESEND_COOLDOWN_SECONDS = 45;
export const OTP_MAX_ATTEMPTS = 5;
export const SESSION_TTL_DAYS = 180;

export function normalizeEmail(email: string): string {
  return String(email || "").trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const norm = normalizeEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(norm) && norm.length <= 254;
}

/** Génère un code numérique à 6 chiffres (000000–999999) cryptographiquement sûr. */
export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

function getOtpPepper(): string {
  const pepper = process.env.BO_OTP_PEPPER || process.env.BO_SESSION_SECRET;
  if (!pepper) {
    throw new BoHttpError(500, "BO_OTP_PEPPER / BO_SESSION_SECRET non configuré", "AUTH_SECRET_MISSING");
  }
  return pepper;
}

function getSessionSecret(): string {
  const secret = process.env.BO_SESSION_SECRET;
  if (!secret) {
    throw new BoHttpError(500, "BO_SESSION_SECRET non configuré", "AUTH_SECRET_MISSING");
  }
  return secret;
}

/**
 * Hachage HMAC-SHA256 liant l'e-mail normalisé et le code OTP à 6 chiffres.
 * Un code valide pour un e-mail ne peut jamais valider un autre e-mail.
 */
export function hashOtpCode(email: string, code: string, pepperOverride?: string): string {
  const pepper = pepperOverride ?? getOtpPepper();
  const payload = `${normalizeEmail(email)}:${String(code).trim()}`;
  return createHmac("sha256", pepper).update(payload).digest("hex");
}

/** Comparaison en temps constant de deux empreintes hexadécimales. */
export function verifyHashConstantTime(expectedHex: string, candidateHex: string): boolean {
  if (!expectedHex || !candidateHex || expectedHex.length !== candidateHex.length) {
    return false;
  }
  try {
    return timingSafeEqual(Buffer.from(expectedHex, "hex"), Buffer.from(candidateHex, "hex"));
  } catch {
    return false;
  }
}

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string, secretOverride?: string): string {
  const secret = secretOverride ?? getSessionSecret();
  return createHmac("sha256", secret).update(token).digest("hex");
}

/** Parse un header Cookie HTTP standard et extrait une valeur par nom. */
export function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      const val = part.slice(idx + 1).trim();
      return val ? decodeURIComponent(val) : null;
    }
  }
  return null;
}

/** Extrait le jeton de session depuis le cookie HttpOnly ou l'en-tête Authorization Bearer. */
export function extractSessionToken(req: Pick<VercelRequest, "headers">): string | null {
  const auth = req.headers?.authorization;
  if (typeof auth === "string" && auth.startsWith("Bearer ")) {
    const token = auth.slice(7).trim();
    if (token) return token;
  }
  const cookieHeader = Array.isArray(req.headers?.cookie)
    ? req.headers.cookie.join("; ")
    : req.headers?.cookie;
  return parseCookieValue(cookieHeader, BO_SESSION_COOKIE);
}

/** Construit l'en-tête Set-Cookie sécurisé pour une session longue (180 jours). */
export function buildSessionCookie(token: string, maxAgeSeconds = SESSION_TTL_DAYS * 86400): string {
  const isProd = process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
  const parts = [
    `${BO_SESSION_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isProd) parts.push("Secure");
  return parts.join("; ");
}

export function buildClearSessionCookie(): string {
  return buildSessionCookie("", 0);
}

/**
 * Résout le contexte authentifié depuis la requête HTTP en vérifiant la session en base.
 * Retourne `null` si absent, expiré ou révoqué.
 */
export async function resolveAuthContext(req: Pick<VercelRequest, "headers">): Promise<AuthContext | null> {
  const rawToken = extractSessionToken(req);
  if (!rawToken) return null;

  const tokenHash = hashSessionToken(rawToken);
  const db = getSupabaseAdmin();

  const { data: sessionRow, error: sessionErr } = await db
    .from("sessions")
    .select("id, person_id, expires_at, revoked_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (sessionErr || !sessionRow) return null;
  if (sessionRow.revoked_at) return null;
  if (new Date(sessionRow.expires_at).getTime() <= Date.now()) return null;

  const { data: person, error: personErr } = await db
    .from("people")
    .select("id, email, email_normalized, full_name, phone, roles, preferred_channel, last_login_at")
    .eq("id", sessionRow.person_id)
    .maybeSingle();

  if (personErr || !person) return null;

  // Résolution parallèle des périmètres : fiches artistes + lieux référent
  const [membersRes, referentVenuesRes] = await Promise.all([
    db
      .from("artist_profile_members")
      .select("artist_profile_id")
      .eq("person_id", person.id),
    db
      .from("venues")
      .select("id")
      .eq("referent_person_id", person.id),
  ]);

  const artistProfileIds = (membersRes.data ?? []).map((r) => String(r.artist_profile_id));
  const referentVenueIds = (referentVenuesRes.data ?? []).map((r) => String(r.id));

  let assignedVenueIds: string[] = [];
  if (artistProfileIds.length > 0) {
    const { data: apps } = await db
      .from("applications")
      .select("id")
      .in("artist_profile_id", artistProfileIds);
    const appIds = (apps ?? []).map((a) => String(a.id));
    if (appIds.length > 0) {
      const { data: placements } = await db
        .from("placements")
        .select("venue_id")
        .in("application_id", appIds);
      assignedVenueIds = Array.from(new Set((placements ?? []).map((p) => String(p.venue_id))));
    }
  }

  return {
    sessionId: String(sessionRow.id),
    person: person as PersonRecord,
    artistProfileIds,
    referentVenueIds,
    assignedVenueIds,
  };
}
