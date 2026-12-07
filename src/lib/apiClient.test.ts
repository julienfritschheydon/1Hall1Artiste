import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch, API_TIMEOUT_MS } from "./apiClient";

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("apiFetch", () => {
  it("refuse un chemin hors de /api/ sans appeler fetch", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response());
    await expect(apiFetch("https://example.com/api/x")).rejects.toThrow(/refusé/);
    await expect(apiFetch("/autre/chemin")).rejects.toThrow(/refusé/);
    expect(spy).not.toHaveBeenCalled();
  });

  it("transmet le chemin, la méthode, les en-têtes et renvoie la Response telle quelle", async () => {
    const res = new Response(JSON.stringify({ ok: true }), { status: 401 });
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(res);
    const out = await apiFetch("/api/visit-register?action=search&q=ab", {
      method: "POST",
      headers: { "x-guide-code": "abc" },
    });
    expect(out).toBe(res);
    const [url, init] = spy.mock.calls[0];
    expect(url).toBe("/api/visit-register?action=search&q=ab");
    expect((init as RequestInit).method).toBe("POST");
    expect((init as RequestInit).headers).toEqual({ "x-guide-code": "abc" });
    expect((init as RequestInit).signal).toBeInstanceOf(AbortSignal);
  });

  it("annule la requête au bout du délai", async () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis, "fetch").mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          (init as RequestInit).signal?.addEventListener("abort", () => reject(new Error("aborted")));
        })
    );
    const pending = apiFetch("/api/lent");
    const assertion = expect(pending).rejects.toThrow("aborted");
    await vi.advanceTimersByTimeAsync(API_TIMEOUT_MS + 1);
    await assertion;
  });

  it("propage l'annulation demandée par l'appelant", async () => {
    const caller = new AbortController();
    vi.spyOn(globalThis, "fetch").mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          (init as RequestInit).signal?.addEventListener("abort", () => reject(new Error("aborted")));
        })
    );
    const pending = apiFetch("/api/x", { signal: caller.signal });
    caller.abort();
    await expect(pending).rejects.toThrow("aborted");
  });
});
