// Point d'entrée unique pour les appels de l'interface vers les routes `api/`.
//
// Règle (lot 7, docs/GARDE-FOUS-AGENTS.md) : un composant ou une page n'appelle
// pas `fetch()` directement. Il passe par `apiFetch`, qui impose :
// - un chemin relatif à `/api/` (pas d'URL absolue, pas d'hôte externe) ;
// - un délai d'annulation, pour qu'une requête bloquée ne fige pas l'écran.
//
// `apiFetch` renvoie la `Response` telle quelle : l'appelant garde sa propre
// gestion des statuts (401, 4xx, JSON), ce qui évite de changer le comportement.

export const API_TIMEOUT_MS = 15000;

export type ApiInit = RequestInit & { timeoutMs?: number };

export function apiFetch(path: string, init: ApiInit = {}): Promise<Response> {
  if (!path.startsWith("/api/")) {
    return Promise.reject(new Error(`apiFetch : chemin hors de /api/ refusé : ${path}`));
  }
  const { timeoutMs = API_TIMEOUT_MS, signal, ...rest } = init;
  const controller = new AbortController();
  const onCallerAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", onCallerAbort);
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(path, { ...rest, signal: controller.signal }).finally(() => {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onCallerAbort);
  });
}
