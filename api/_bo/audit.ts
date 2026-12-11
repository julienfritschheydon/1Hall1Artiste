// Journal d'audit transversal (audit_logs).
// Permet de tracer toute action sensible : qui a fait quoi, sur quelle entité et quand.

import { getSupabaseAdmin } from "./db.js";

export interface AuditEntry {
  actorPersonId: string | null;
  action: string;
  entityType: string;
  entityId?: string;
  payload?: Record<string, unknown>;
  ipAddress?: string | null;
}

/**
 * Enregistre une entrée dans `audit_logs`.
 * Ne bloque jamais le flux métier en cas d'erreur secondaire, mais journalise l'incident.
 */
export async function writeAuditLog(entry: AuditEntry): Promise<void> {
  try {
    const db = getSupabaseAdmin();
    const { error } = await db.from("audit_logs").insert({
      actor_person_id: entry.actorPersonId,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? "",
      payload: entry.payload ?? {},
      ip_address: entry.ipAddress ?? null,
    });
    if (error) {
      console.error("[bo:audit] Échec insertion audit_logs:", error.message);
    }
  } catch (err) {
    console.error("[bo:audit] Exception audit_logs:", err);
  }
}
