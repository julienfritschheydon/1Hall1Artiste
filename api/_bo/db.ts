// Client Supabase serveur (service_role) pour le back-office 2027.
// Ne jamais importer ce fichier depuis `src/` (bloqué par ESLint).

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { BoHttpError } from "./types.js";

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/**
 * Retourne un client Supabase admin (service_role), sans persistance de session client.
 * Lève une BoHttpError(500) explicite si les variables d'environnement manquent.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (cachedClient) return cachedClient;

  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new BoHttpError(
      500,
      "Configuration Supabase manquante (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)",
      "SUPABASE_NOT_CONFIGURED"
    );
  }

  cachedClient = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return cachedClient;
}
