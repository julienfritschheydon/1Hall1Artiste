// Règles d'autorisation côté serveur (PLAN-2027 §5 & §6).
//
// Invariants :
// - Un artiste ne voit que ses fiches, candidatures, conversations et son lieu attribué.
// - Un·e référent·e ne voit/gère que son lieu attribué.
// - L'orga voit et gère tout.
// - Un même compte peut cumuler plusieurs rôles.

import { BoHttpError, type AuthContext, type BoRole } from "./types.js";

export function hasRole(ctx: AuthContext | null, role: BoRole): boolean {
  return Boolean(ctx && ctx.person.roles.includes(role));
}

export function isOrga(ctx: AuthContext | null): boolean {
  return hasRole(ctx, "orga");
}

export function requireAuth(ctx: AuthContext | null): AuthContext {
  if (!ctx) {
    throw new BoHttpError(401, "Connexion requise", "UNAUTHORIZED");
  }
  return ctx;
}

export function requireRole(ctx: AuthContext | null, ...allowed: BoRole[]): AuthContext {
  const authed = requireAuth(ctx);
  if (allowed.some((role) => authed.person.roles.includes(role))) {
    return authed;
  }
  throw new BoHttpError(403, "Accès refusé pour ce rôle", "FORBIDDEN");
}

export function canAccessArtistProfile(ctx: AuthContext | null, artistProfileId: string): boolean {
  if (!ctx || !artistProfileId) return false;
  if (isOrga(ctx)) return true;
  return ctx.artistProfileIds.includes(artistProfileId);
}

export function requireArtistProfileAccess(ctx: AuthContext | null, artistProfileId: string): AuthContext {
  const authed = requireAuth(ctx);
  if (!canAccessArtistProfile(authed, artistProfileId)) {
    throw new BoHttpError(403, "Vous n'avez pas accès à cette fiche artiste", "FORBIDDEN_PROFILE");
  }
  return authed;
}

export function canAccessApplication(
  ctx: AuthContext | null,
  application: { artist_profile_id: string }
): boolean {
  return canAccessArtistProfile(ctx, application.artist_profile_id);
}

export function canAccessConversation(
  ctx: AuthContext | null,
  conversation: { artist_profile_id: string | null }
): boolean {
  if (!ctx) return false;
  if (isOrga(ctx)) return true;
  if (!conversation.artist_profile_id) return false;
  return ctx.artistProfileIds.includes(conversation.artist_profile_id);
}

/**
 * Lecture d'un lieu : orga, référent de ce lieu, ou artiste placé dans ce lieu.
 */
export function canAccessVenue(ctx: AuthContext | null, venueId: string): boolean {
  if (!ctx || !venueId) return false;
  if (isOrga(ctx)) return true;
  if (hasRole(ctx, "referent") && ctx.referentVenueIds.includes(venueId)) return true;
  return ctx.assignedVenueIds.includes(venueId);
}

/**
 * Gestion logistique d'un lieu (livraison Mairie, confirmation remise/retours) :
 * réservée à l'orga ou au référent de ce lieu précis.
 */
export function canManageVenueHandover(ctx: AuthContext | null, venueId: string): boolean {
  if (!ctx || !venueId) return false;
  if (isOrga(ctx)) return true;
  return hasRole(ctx, "referent") && ctx.referentVenueIds.includes(venueId);
}

export function requireVenueHandoverAccess(ctx: AuthContext | null, venueId: string): AuthContext {
  const authed = requireAuth(ctx);
  if (!canManageVenueHandover(authed, venueId)) {
    throw new BoHttpError(403, "Accès réservé au référent de ce lieu ou à l'équipe orga", "FORBIDDEN_VENUE");
  }
  return authed;
}
