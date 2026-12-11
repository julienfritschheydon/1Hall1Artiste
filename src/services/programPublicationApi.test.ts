// Tests de sécurité et de cycle de vie pour /api/program (off / building / live).
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VercelRequest, VercelResponse } from "@vercel/node";

const { rtdbGet, rtdbPut, fetchCsv, fetchArtistOverrides } = vi.hoisted(() => ({
  rtdbGet: vi.fn(),
  rtdbPut: vi.fn(),
  fetchCsv: vi.fn(),
  fetchArtistOverrides: vi.fn(),
}));

vi.mock("../../api/_firebase.js", () => ({
  rtdbGet,
  rtdbPut,
  rtdbPatch: vi.fn(),
  rtdbDelete: vi.fn(),
  rtdbGetWithEtag: vi.fn(),
  rtdbPutIfMatch: vi.fn(),
}));

vi.mock("../../api/_overrides.js", () => ({
  fetchArtistOverrides,
  applyOverrides: <T,>(items: T[]) => items,
}));

vi.mock("../../api/_sheets.js", async () => {
  const actual = await vi.importActual<typeof import("../../api/_sheets")>("../../api/_sheets");
  return { ...actual, fetchCsv };
});

import { createAdminToken } from "../../api/_token";
import programHandler from "../../api/program";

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

describe("Cycle de vie de publication /api/program", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchArtistOverrides.mockResolvedValue({});
    fetchCsv.mockResolvedValue(
      "Prénom et Nom de l'artiste,Samedi,Dimanche,Adresse expo\nMalou Tual,Oui,Oui,quai-turenne-8"
    );
  });

  it("renvoie une liste vide sans appeler Google Sheets lorsque mode = off", async () => {
    rtdbGet.mockResolvedValue({ mode: "off", editionYear: 2027, message: "Pause hivernale" });

    const res = makeRes();
    await programHandler({ method: "GET", headers: {}, query: {} } as unknown as VercelRequest, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(fetchCsv).not.toHaveBeenCalled();
    const body = res.json.mock.calls[0][0];
    expect(body.events).toEqual([]);
    expect(body.artists).toEqual([]);
    expect(body.publication.mode).toBe("off");
    expect(body.publication.editionYear).toBe(2027);
  });

  it("renvoie les artistes et le statut building en phase de construction", async () => {
    rtdbGet.mockResolvedValue({ mode: "building", editionYear: 2027 });

    const res = makeRes();
    await programHandler({ method: "GET", headers: {}, query: {} } as unknown as VercelRequest, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(fetchCsv).toHaveBeenCalled();
    const body = res.json.mock.calls[0][0];
    expect(body.events.length).toBeGreaterThan(0);
    expect(body.publication.mode).toBe("building");
  });

  it("refuse POST sans authentification admin (401)", async () => {
    const res = makeRes();
    await programHandler(
      { method: "POST", headers: {}, body: { mode: "off", editionYear: 2027 } } as unknown as VercelRequest,
      res
    );
    expect(res.status).toHaveBeenCalledWith(401);
    expect(rtdbPut).not.toHaveBeenCalled();
  });

  it("refuse POST avec un mode invalide (400) même authentifié", async () => {
    const res = makeRes();
    await programHandler(
      {
        method: "POST",
        headers: { authorization: `Bearer ${createAdminToken()}` },
        body: { mode: "invalid_mode", editionYear: 2027 },
      } as unknown as VercelRequest,
      res
    );
    expect(res.status).toHaveBeenCalledWith(400);
    expect(rtdbPut).not.toHaveBeenCalled();
  });

  it("enregistre le nouveau mode dans RTDB sur POST admin valide (200)", async () => {
    const res = makeRes();
    await programHandler(
      {
        method: "POST",
        headers: { authorization: `Bearer ${createAdminToken()}` },
        body: { mode: "building", editionYear: 2027, message: "Inscriptions en cours" },
      } as unknown as VercelRequest,
      res
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(rtdbPut).toHaveBeenCalledWith(
      "app-settings/program",
      expect.objectContaining({
        mode: "building",
        editionYear: 2027,
        message: "Inscriptions en cours",
      })
    );
  });

  it("désactive le cache edge (no-store) lorsque ?fresh est fourni", async () => {
    rtdbGet.mockResolvedValue({ mode: "off", editionYear: 2027 });

    const res = makeRes();
    await programHandler(
      { method: "GET", headers: {}, query: { fresh: "123" } } as unknown as VercelRequest,
      res
    );

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.setHeader).toHaveBeenCalledWith("Cache-Control", "no-store");
  });

  it("verrouille app-settings dans firebase-database-rules.json", () => {
    const rulesPath = path.resolve(process.cwd(), "firebase-database-rules.json");
    const rules = JSON.parse(fs.readFileSync(rulesPath, "utf8"));
    expect(rules.rules["app-settings"]).toEqual({
      ".read": false,
      ".write": false,
    });
  });
});
