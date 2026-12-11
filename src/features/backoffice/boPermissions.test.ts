import { describe, it, expect } from "vitest";
import {
  hasRole,
  isOrga,
  requireAuth,
  requireRole,
  canAccessArtistProfile,
  requireArtistProfileAccess,
  canAccessApplication,
  canAccessConversation,
  canAccessVenue,
  canManageVenueHandover,
  requireVenueHandoverAccess,
} from "../../../api/_bo/permissions";
import {
  normalizeEmail,
  isValidEmail,
  generateOtpCode,
  hashOtpCode,
  verifyHashConstantTime,
  parseCookieValue,
  extractSessionToken,
  buildSessionCookie,
  BO_SESSION_COOKIE,
} from "../../../api/_bo/auth";
import { BoHttpError, type AuthContext } from "../../../api/_bo/types";

function makeCtx(overrides: Partial<AuthContext> = {}): AuthContext {
  return {
    sessionId: "sess-1",
    person: {
      id: "person-1",
      email: "claire.mahe@exemple.fr",
      email_normalized: "claire.mahe@exemple.fr",
      full_name: "Claire Mahé",
      phone: "06 12 34 56 78",
      roles: ["artist"],
      preferred_channel: "push",
      last_login_at: null,
    },
    artistProfileIds: ["profile-claire", "profile-lune-rousse"],
    referentVenueIds: [],
    assignedVenueIds: ["venue-8-turenne"],
    ...overrides,
  };
}

describe("L0.3 — Droits et rôles côté serveur (api/_bo/permissions)", () => {
  it("refuse tout accès si non authentifié", () => {
    expect(hasRole(null, "artist")).toBe(false);
    expect(isOrga(null)).toBe(false);
    expect(canAccessArtistProfile(null, "profile-claire")).toBe(false);
    expect(canAccessVenue(null, "venue-8-turenne")).toBe(false);
    expect(() => requireAuth(null)).toThrowError(BoHttpError);
    try {
      requireAuth(null);
    } catch (err) {
      expect((err as BoHttpError).status).toBe(401);
    }
  });

  it("isole un artiste sur ses propres fiches, candidatures, conversations et son lieu", () => {
    const claire = makeCtx();

    // Ses propres ressources
    expect(canAccessArtistProfile(claire, "profile-claire")).toBe(true);
    expect(canAccessArtistProfile(claire, "profile-lune-rousse")).toBe(true);
    expect(canAccessApplication(claire, { artist_profile_id: "profile-claire" })).toBe(true);
    expect(canAccessConversation(claire, { artist_profile_id: "profile-claire" })).toBe(true);
    expect(canAccessVenue(claire, "venue-8-turenne")).toBe(true);

    // Ressources d'un autre artiste ou non rattachées
    expect(canAccessArtistProfile(claire, "profile-tom")).toBe(false);
    expect(canAccessApplication(claire, { artist_profile_id: "profile-tom" })).toBe(false);
    expect(canAccessConversation(claire, { artist_profile_id: "profile-tom" })).toBe(false);
    expect(canAccessConversation(claire, { artist_profile_id: null })).toBe(false);
    expect(canAccessVenue(claire, "venue-cour-ovale")).toBe(false);

    // Un artiste ne gère jamais la remise/livraison référent
    expect(canManageVenueHandover(claire, "venue-8-turenne")).toBe(false);
    expect(() => requireArtistProfileAccess(claire, "profile-tom")).toThrowError(BoHttpError);
    expect(() => requireRole(claire, "orga")).toThrowError(BoHttpError);
  });

  it("isole un·e référent·e uniquement sur son lieu attribué", () => {
    const helene = makeCtx({
      person: {
        id: "person-helene",
        email: "helene.d@exemple.fr",
        email_normalized: "helene.d@exemple.fr",
        full_name: "Hélène D.",
        phone: "06 11 22 33 44",
        roles: ["referent"],
        preferred_channel: "push",
        last_login_at: null,
      },
      artistProfileIds: [],
      referentVenueIds: ["venue-8-turenne"],
      assignedVenueIds: [],
    });

    expect(canAccessVenue(helene, "venue-8-turenne")).toBe(true);
    expect(canManageVenueHandover(helene, "venue-8-turenne")).toBe(true);
    expect(requireVenueHandoverAccess(helene, "venue-8-turenne")).toBe(helene);

    expect(canAccessVenue(helene, "venue-32-kervegan")).toBe(false);
    expect(canManageVenueHandover(helene, "venue-32-kervegan")).toBe(false);
    expect(canAccessArtistProfile(helene, "profile-claire")).toBe(false);
    expect(() => requireVenueHandoverAccess(helene, "venue-32-kervegan")).toThrowError(BoHttpError);
  });

  it("donne accès complet à l'orga (y compris conversations non classées)", () => {
    const orga = makeCtx({
      person: {
        id: "person-orga",
        email: "orga@1hall1artiste.fr",
        email_normalized: "orga@1hall1artiste.fr",
        full_name: "Équipe Orga",
        phone: "",
        roles: ["orga"],
        preferred_channel: "push",
        last_login_at: null,
      },
      artistProfileIds: [],
      referentVenueIds: [],
      assignedVenueIds: [],
    });

    expect(isOrga(orga)).toBe(true);
    expect(canAccessArtistProfile(orga, "n-importe-quelle-fiche")).toBe(true);
    expect(canAccessConversation(orga, { artist_profile_id: null })).toBe(true);
    expect(canAccessVenue(orga, "n-importe-quel-lieu")).toBe(true);
    expect(canManageVenueHandover(orga, "n-importe-quel-lieu")).toBe(true);
  });

  it("supporte un compte cumulant plusieurs rôles (artist + referent)", () => {
    const dual = makeCtx({
      person: {
        ...makeCtx().person,
        roles: ["artist", "referent"],
      },
      artistProfileIds: ["profile-claire"],
      referentVenueIds: ["venue-8-turenne"],
      assignedVenueIds: ["venue-10-turenne"],
    });

    expect(canAccessArtistProfile(dual, "profile-claire")).toBe(true);
    expect(canManageVenueHandover(dual, "venue-8-turenne")).toBe(true);
    expect(canAccessVenue(dual, "venue-10-turenne")).toBe(true);
    expect(canManageVenueHandover(dual, "venue-10-turenne")).toBe(false);
  });
});

describe("L0.3 — Primitives OTP & session (api/_bo/auth)", () => {
  it("normalise et valide les adresses e-mail", () => {
    expect(normalizeEmail("  Claire.Mahe@Exemple.FR ")).toBe("claire.mahe@exemple.fr");
    expect(isValidEmail("claire.mahe@exemple.fr")).toBe(true);
    expect(isValidEmail("pas-un-email")).toBe(false);
    expect(isValidEmail("")).toBe(false);
  });

  it("génère des codes OTP à 6 chiffres exactement", () => {
    for (let i = 0; i < 20; i++) {
      const code = generateOtpCode();
      expect(code).toMatch(/^\d{6}$/);
    }
  });

  it("lie le hachage OTP à la fois à l'e-mail normalisé et au code", () => {
    const pepper = "test-pepper-32-chars-minimum-0001";
    const h1 = hashOtpCode("Claire@Exemple.fr", "123456", pepper);
    const h2 = hashOtpCode("  claire@exemple.fr ", "123456", pepper);
    const hWrongCode = hashOtpCode("claire@exemple.fr", "654321", pepper);
    const hWrongEmail = hashOtpCode("autre@exemple.fr", "123456", pepper);

    expect(verifyHashConstantTime(h1, h2)).toBe(true);
    expect(verifyHashConstantTime(h1, hWrongCode)).toBe(false);
    expect(verifyHashConstantTime(h1, hWrongEmail)).toBe(false);
  });

  it("extrait le jeton de session depuis Cookie ou Authorization Bearer", () => {
    expect(parseCookieValue(`foo=1; ${BO_SESSION_COOKIE}=tok_abc123; bar=2`, BO_SESSION_COOKIE)).toBe(
      "tok_abc123"
    );
    expect(
      extractSessionToken({
        headers: { cookie: `${BO_SESSION_COOKIE}=cookie_tok` },
      })
    ).toBe("cookie_tok");
    expect(
      extractSessionToken({
        headers: { authorization: "Bearer bearer_tok", cookie: `${BO_SESSION_COOKIE}=cookie_tok` },
      })
    ).toBe("bearer_tok");

    const setCookie = buildSessionCookie("tok_xyz", 3600);
    expect(setCookie).toContain(`${BO_SESSION_COOKIE}=tok_xyz`);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
  });
});
