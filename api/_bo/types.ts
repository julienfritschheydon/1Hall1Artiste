// Types partagés du back-office 2027 (côté serveur api/_bo/*)

export type BoRole = "artist" | "orga" | "referent";

export type PreferredChannel = "push" | "email";

export interface PersonRecord {
  id: string;
  email: string;
  email_normalized: string;
  full_name: string;
  phone: string;
  roles: BoRole[];
  preferred_channel: PreferredChannel;
  last_login_at: string | null;
}

/**
 * Contexte authentifié résolu côté serveur à chaque requête.
 * Contient uniquement les identifiants vérifiés en base pour contrôler les droits.
 */
export interface AuthContext {
  sessionId: string;
  person: PersonRecord;
  /** Fiches artistes que ce compte a le droit de consulter et modifier */
  artistProfileIds: string[];
  /** Lieux dont ce compte est référent·e */
  referentVenueIds: string[];
  /** Lieux dans lesquels au moins une fiche de ce compte est placée */
  assignedVenueIds: string[];
}

export class BoHttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code = "BO_ERROR") {
    super(message);
    this.name = "BoHttpError";
    this.status = status;
    this.code = code;
  }
}
