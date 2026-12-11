// Client API du back-office 2027.
// Passe exclusivement par apiFetch() (garde-fou src/lib/apiClient.ts).

import { apiFetch } from "@/lib/apiClient";

export type BoRole = "artist" | "orga" | "referent";

export interface BoEditionPublic {
  id: string;
  year: number;
  label: string;
  status: string;
  applications_open_at: string | null;
  applications_close_at: string | null;
  results_announcement_at: string | null;
  festival_day1_date: string | null;
  festival_day2_date: string | null;
}

export interface BoPerson {
  id: string;
  email: string;
  full_name: string;
  phone: string;
  roles: BoRole[];
  preferred_channel: "push" | "email";
}

export interface BoArtistProfileSummary {
  id: string;
  slug: string;
  display_name: string;
  proposition_type: string;
  discipline: string;
  presentation: string;
  photo_path: string | null;
  photo_credit: string;
  website: string;
  instagram: string;
  facebook: string;
  past_editions: number[];
}

export interface BoApplicationSummary {
  id: string;
  artist_profile_id: string;
  status: "draft" | "submitted" | "retained" | "maybe" | "rejected" | "withdrawn";
  submitted_at: string | null;
  updated_at: string;
}

export interface BoSessionResponse {
  authenticated: boolean;
  person?: BoPerson;
  artistProfiles?: BoArtistProfileSummary[];
  applications?: BoApplicationSummary[];
  referentVenueIds?: string[];
  assignedVenueIds?: string[];
  edition: BoEditionPublic | null;
}

export interface RequestCodeResponse {
  ok: boolean;
  cooldownSeconds: number;
  expiresInMinutes: number;
  devCode?: string;
}

export interface VerifyCodeResponse {
  ok: boolean;
  person: BoPerson;
  artistProfiles: BoArtistProfileSummary[];
  applications?: BoApplicationSummary[];
  edition: BoEditionPublic | null;
}

export class BoClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterSeconds?: number;

  constructor(status: number, message: string, code = "BO_ERROR", retryAfterSeconds?: number) {
    super(message);
    this.name = "BoClientError";
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

async function boCall<T>(
  action: string,
  init: RequestInit = {},
  params?: Record<string, string | undefined>
): Promise<T> {
  const qs = new URLSearchParams({ action });
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") {
        qs.set(key, value);
      }
    }
  }
  const res = await apiFetch(`/api/bo?${qs.toString()}`, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
    ...init,
  });

  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new BoClientError(
      res.status,
      String(payload.error || "Une erreur est survenue."),
      String(payload.code || "BO_ERROR"),
      typeof payload.retryAfterSeconds === "number" ? payload.retryAfterSeconds : undefined
    );
  }
  return payload as T;
}

export function fetchPublicEdition(): Promise<{ edition: BoEditionPublic | null }> {
  return boCall("edition-public", { method: "GET" });
}

export function fetchBoSession(): Promise<BoSessionResponse> {
  return boCall("auth-me", { method: "GET" });
}

export function requestOtpCode(email: string): Promise<RequestCodeResponse> {
  return boCall("auth-request-code", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export function verifyOtpCode(email: string, code: string): Promise<VerifyCodeResponse> {
  return boCall("auth-verify-code", {
    method: "POST",
    body: JSON.stringify({ email, code }),
  });
}

export function logoutBoSession(): Promise<{ ok: boolean }> {
  return boCall("auth-logout", { method: "POST" });
}

export function submitEmailRecovery(input: {
  oldEmail: string;
  newEmail: string;
  artistName: string;
  message: string;
}): Promise<{ ok: boolean; id: string }> {
  return boCall("auth-email-recovery", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export interface BoApplicationDetail {
  id: string;
  edition_id: string;
  artist_profile_id: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  proposition_type: string;
  discipline: string;
  artwork_format: string;
  artwork_count: number | null;
  dispositions: string[];
  desired_neighbor: string;
  days_mode: "sat" | "sun" | "both";
  night_storage_needed: boolean;
  night_storage_details: string;
  schedule_constraints: string;
  message_to_orga: string;
  status: "draft" | "submitted" | "retained" | "maybe" | "rejected" | "withdrawn";
  submitted_at: string | null;
  updated_at: string;
}

export interface ApplicationSavePayload {
  mode: "draft" | "submit";
  profileId: string | null;
  propositionType: string;
  displayName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  discipline: string;
  presentation: string;
  photoPath: string | null;
  photoCredit: string;
  website: string;
  instagram: string;
  facebook: string;
  artworkFormat: string;
  artworkCount: number | null;
  dispositions: string[];
  desiredNeighbor: string;
  daysMode: "sat" | "sun" | "both";
  nightStorageNeeded: boolean;
  nightStorageDetails: string;
  scheduleConstraints: string;
  messageToOrga: string;
}

export function fetchApplicationDetail(profileId: string | null): Promise<{
  edition: BoEditionPublic;
  profile: BoArtistProfileSummary | null;
  application: BoApplicationDetail | null;
}> {
  return boCall(
    "application-get",
    { method: "GET" },
    profileId ? { profileId } : undefined
  );
}

export function saveApplication(payload: ApplicationSavePayload): Promise<{
  ok: boolean;
  profileId: string;
  application: BoApplicationDetail;
}> {
  return boCall("application-save", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function uploadArtistPhoto(dataUrl: string): Promise<{
  ok: boolean;
  photoPath: string;
}> {
  return boCall("application-photo-upload", {
    method: "POST",
    body: JSON.stringify({ dataUrl }),
  });
}
