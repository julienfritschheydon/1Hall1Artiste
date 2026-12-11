// Tests de sécurité et d'agrégation de l'API Statistiques Rallye (?scope=rallye-stats).
// Placé sous src/ car l'include vitest est limité à src/**/*.test.{ts,tsx}.
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VercelRequest, VercelResponse } from "@vercel/node";

const { rtdbGet, rtdbGetWithEtag, rtdbPutIfMatch } = vi.hoisted(() => ({
  rtdbGet: vi.fn(),
  rtdbGetWithEtag: vi.fn(),
  rtdbPutIfMatch: vi.fn(),
}));

vi.mock("../../api/_firebase.js", () => ({
  rtdbGet,
  rtdbGetWithEtag,
  rtdbPutIfMatch,
  rtdbPut: vi.fn(),
  rtdbDelete: vi.fn(),
}));

import { createAdminToken } from "../../api/_token";
import communityHandler from "../../api/community";

process.env.ADMIN_SECRET = randomBytes(24).toString("hex");
process.env.ADMIN_PASSWORD = randomBytes(12).toString("hex");

function makeRes() {
  const res: Record<string, unknown> = {};
  res.setHeader = vi.fn();
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  res.end = vi.fn().mockReturnValue(res);
  return res as unknown as VercelResponse & {
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
}

function makeReq(overrides: Partial<VercelRequest> = {}): VercelRequest {
  return {
    method: "GET",
    query: { scope: "rallye-stats" },
    headers: { "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 200) + 1}` },
    body: {},
    ...overrides,
  } as unknown as VercelRequest;
}

describe("Sécurité & API /api/community?scope=rallye-stats", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rtdbGetWithEtag.mockResolvedValue({ value: null, etag: "etag-1" });
    rtdbPutIfMatch.mockResolvedValue(true);
  });

  it("refuse GET sans token admin (401)", async () => {
    const res = makeRes();
    await communityHandler(makeReq({ method: "GET" }), res);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(rtdbGet).not.toHaveBeenCalled();
  });

  it("refuse GET avec un token falsifié (401)", async () => {
    const res = makeRes();
    await communityHandler(
      makeReq({
        method: "GET",
        headers: { authorization: "Bearer faux.token.invalide" },
      }),
      res
    );
    expect(res.status).toHaveBeenCalledWith(401);
    expect(rtdbGet).not.toHaveBeenCalled();
  });

  it("autorise GET avec un token admin signé et agrège correctement les compteurs", async () => {
    const today = new Date().toISOString().slice(0, 10);
    rtdbGet.mockResolvedValue({
      [today]: {
        started: 10,
        completed: 7,
        diplomaDownloaded: 5,
        detourArtist: 4,
        settingsDuo: 8,
        settingsVoice: 9,
        settingsGps: 6,
        ranks: { "Capitaine de Feydeau": 4, "Matelot Intrépide": 1 },
        questions: { q01: { solved: 9, helped: 1, skipped: 0 } },
      },
    });

    const token = createAdminToken();
    const res = makeRes();
    await communityHandler(
      makeReq({
        method: "GET",
        query: { scope: "rallye-stats", days: "30" },
        headers: { authorization: `Bearer ${token}` },
      }),
      res
    );

    expect(res.status).toHaveBeenCalledWith(200);
    const body = res.json.mock.calls[0][0];
    expect(body.totals.started).toBe(10);
    expect(body.totals.completed).toBe(7);
    expect(body.totals.detourArtist).toBe(4);
    expect(body.questions[0]).toEqual({ id: 1, solved: 9, helped: 1, skipped: 0 });
  });

  it("rejette les payloads POST invalides ou hors liste blanche (400)", async () => {
    const badBodies = [
      { event: "drop_table" },
      { event: "enigma_solved", questionId: 0 },
      { event: "enigma_solved", questionId: 18 },
      { event: "enigma_solved", questionId: "../admin" },
      null,
    ];

    for (const body of badBodies) {
      const res = makeRes();
      await communityHandler(makeReq({ method: "POST", body }), res);
      expect(res.status).toHaveBeenCalledWith(400);
    }
    expect(rtdbPutIfMatch).not.toHaveBeenCalled();
  });

  it("supprime toute donnée personnelle (PII) avant écriture RTDB et filtre le grade", async () => {
    const res = makeRes();
    await communityHandler(
      makeReq({
        method: "POST",
        body: {
          event: "diploma_downloaded",
          rank: "<script>alert(1)</script>",
          email: "enfant@example.com",
          customCrewName: "Prénom Enfant",
          gps: { lat: 47.21, lng: -1.55 },
        },
      }),
      res
    );

    expect(res.status).toHaveBeenCalledWith(200);
    expect(rtdbPutIfMatch).toHaveBeenCalledTimes(1);
    const written = JSON.stringify(rtdbPutIfMatch.mock.calls[0][1]);
    expect(written).not.toContain("enfant@example.com");
    expect(written).not.toContain("Prénom Enfant");
    expect(written).not.toContain("<script>");
  });

  it("applique le rate-limit (429) au-delà de 60 requêtes par minute depuis la même IP", async () => {
    const fixedIp = "203.0.113.77";
    for (let i = 0; i < 60; i++) {
      const res = makeRes();
      await communityHandler(
        makeReq({
          method: "POST",
          headers: { "x-forwarded-for": fixedIp },
          body: { event: "detour_artist" },
        }),
        res
      );
      expect(res.status).toHaveBeenCalledWith(200);
    }

    const blockedRes = makeRes();
    await communityHandler(
      makeReq({
        method: "POST",
        headers: { "x-forwarded-for": fixedIp },
        body: { event: "detour_artist" },
      }),
      blockedRes
    );
    expect(blockedRes.status).toHaveBeenCalledWith(429);
  });

  it("refuse les méthodes non autorisées (DELETE -> 405)", async () => {
    const res = makeRes();
    await communityHandler(makeReq({ method: "DELETE" }), res);
    expect(res.status).toHaveBeenCalledWith(405);
  });

  it("verrouille rallye-stats en lecture/écriture directe dans firebase-database-rules.json", () => {
    const rulesPath = path.resolve(process.cwd(), "firebase-database-rules.json");
    const rules = JSON.parse(fs.readFileSync(rulesPath, "utf8"));
    expect(rules.rules["rallye-stats"]).toEqual({
      ".read": false,
      ".write": false,
    });
  });
});
