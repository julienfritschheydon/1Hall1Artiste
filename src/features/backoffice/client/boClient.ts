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

export function fetchVapidPublicKey(): Promise<{ publicKey: string | null }> {
  return boCall("push-vapid-key", { method: "GET" });
}

export function savePushSubscription(sub: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}): Promise<{ ok: boolean; preferredChannel: "push" }> {
  return boCall("push-subscribe", {
    method: "POST",
    body: JSON.stringify(sub),
  });
}

export function updateNotificationPreference(
  preferredChannel: "push" | "email"
): Promise<{ ok: boolean; preferredChannel: "push" | "email" }> {
  return boCall("preferences-update", {
    method: "POST",
    body: JSON.stringify({ preferredChannel }),
  });
}

export interface BoArtistHomeResponse {
  edition: BoEditionPublic;
  profile: {
    id: string;
    display_name: string;
    proposition_type: string;
    discipline: string;
  };
  applicationStatus: string | null;
  shouldPromptInstall: boolean;
  currentTask: {
    id: string;
    code: string;
    title: string;
    description: string;
    dueAt: string | null;
    actionRoute: string;
    progressDone?: number;
    progressTotal?: number;
  } | null;
  agreed: {
    venue: string;
    neighbors: string;
    days: string;
    equipment: string;
    referent: string;
  };
  timeline: Array<{
    code: string;
    label: string;
    state: "done" | "current" | "upcoming";
    dateLabel: string;
  }>;
}

export function fetchArtistHome(profileId: string): Promise<BoArtistHomeResponse> {
  return boCall("artist-home", { method: "GET" }, { profileId });
}

export interface BoWorkflowStep {
  id: string;
  code: string;
  title: string;
  target_role: "artist" | "referent" | "orga";
  trigger_type: "date" | "event";
  trigger_date_field: string | null;
  trigger_offset_days: number;
  trigger_event: string | null;
  action_label: string;
  action_route: string;
  reminder_after_days: number | null;
  email_fallback_after_days: number | null;
  alert_orga_after_days: number | null;
  notification_template: string;
  active: boolean;
  sort_order: number;
}

export interface BoOrgaHomeResponse {
  edition: {
    id: string;
    year: number;
    label: string;
    daysUntilFestival: number | null;
  };
  currentStep: {
    id: string;
    title: string;
    doneCount: number;
    totalCount: number;
  } | null;
  overdueTasks: Array<{
    id: string;
    personName: string;
    stepTitle: string;
    preferredChannel: string;
    remindersSent: number;
  }>;
  overdueTotal: number;
  counts: {
    submittedApplications: number;
    pendingConcertSlots: number;
    unreadConversations: number;
    pendingRecoveries: number;
  };
  pendingRecoveries: Array<{
    id: string;
    artist_name: string;
    old_email: string;
    new_email: string;
    created_at: string;
  }>;
  upcomingSteps: Array<{
    id: string;
    title: string;
    targetRole: string;
    whenLabel: string;
  }>;
}

export function fetchOrgaHome(): Promise<BoOrgaHomeResponse> {
  return boCall("orga-home", { method: "GET" });
}

export function remindOrgaTask(taskId: string): Promise<{ ok: boolean; mailOk: boolean }> {
  return boCall("orga-task-remind", {
    method: "POST",
    body: JSON.stringify({ taskId }),
  });
}

export function fetchOrgaWorkflow(): Promise<{ edition: BoEditionPublic; steps: BoWorkflowStep[] }> {
  return boCall("orga-workflow-list", { method: "GET" });
}

export function saveOrgaWorkflowStep(
  step: Partial<BoWorkflowStep> & { title: string }
): Promise<{ ok: boolean; step: BoWorkflowStep }> {
  return boCall("orga-workflow-save", {
    method: "POST",
    body: JSON.stringify(step),
  });
}

export function sendOrgaWorkflowTest(
  stepId: string
): Promise<{ ok: boolean; preview: string; skipped: boolean }> {
  return boCall("orga-workflow-test", {
    method: "POST",
    body: JSON.stringify({ stepId }),
  });
}

export interface BoSelectionCandidate {
  id: string;
  artist_profile_id: string;
  display_name: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  proposition_type: string;
  discipline: string;
  presentation: string;
  photo_path: string | null;
  website: string;
  instagram: string;
  facebook: string;
  past_editions: number[];
  artwork_format: string;
  artwork_count: number | null;
  dispositions: string[];
  desired_neighbor: string;
  days_mode: "sat" | "sun" | "both";
  night_storage_needed: boolean;
  night_storage_details: string;
  schedule_constraints: string;
  message_to_orga: string;
  status: "submitted" | "retained" | "maybe" | "rejected";
  internal_note: string;
  result_notified_at: string | null;
  submitted_at: string | null;
}

export interface BoSelectionListResponse {
  edition: { id: string; year: number; label: string };
  counts: {
    total: number;
    toReview: number;
    retained: number;
    maybe: number;
    rejected: number;
    unnotified: number;
  };
  disciplineCounts: Record<string, number>;
  candidates: BoSelectionCandidate[];
}

export function fetchOrgaSelection(): Promise<BoSelectionListResponse> {
  return boCall("orga-selection-list", { method: "GET" });
}

export function decideSelection(input: {
  applicationId: string;
  status: "submitted" | "retained" | "maybe" | "rejected";
  internalNote: string;
}): Promise<{ ok: boolean }> {
  return boCall("orga-selection-decide", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function announceSelectionResults(): Promise<{
  ok: boolean;
  notifiedRetained: number;
  notifiedRejected: number;
  failed: number;
}> {
  return boCall("orga-selection-announce", { method: "POST" });
}

export interface BoVenueFact {
  id: string;
  venue_id: string;
  category: string;
  label: string;
  details: string;
  requires_electricity: boolean;
}

export interface BoVenueZone {
  id: string;
  venue_id: string;
  name: string;
  description: string;
  max_artists: number;
}

export interface BoVenueFull {
  id: string;
  public_location_id: string | null;
  name: string;
  address: string;
  capacity: number;
  is_concert_venue: boolean;
  notes: string;
  placedCount: number;
  referent: { full_name: string; email: string; phone: string } | null;
  facts: BoVenueFact[];
  zones: BoVenueZone[];
}

export interface BoPlacementArtist {
  id: string;
  artist_profile_id: string;
  display_name: string;
  photo_path: string | null;
  proposition_type: string;
  discipline: string;
  artwork_format: string;
  artwork_count: number | null;
  dispositions: string[];
  desired_neighbor: string;
  days_mode: "sat" | "sun" | "both";
  placement: {
    id: string;
    venue_id: string;
    venue_zone_id: string | null;
    status: "proposed" | "confirmed" | "question";
  } | null;
}

export function fetchOrgaPlacements(): Promise<{
  edition: { id: string; year: number; label: string };
  artists: BoPlacementArtist[];
  venues: BoVenueFull[];
}> {
  return boCall("orga-placement-list", { method: "GET" });
}

export function proposePlacement(input: {
  applicationId: string;
  venueId: string;
  venueZoneId?: string | null;
}): Promise<{ ok: boolean }> {
  return boCall("orga-placement-propose", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function saveOrgaVenue(input: Record<string, unknown>): Promise<{ ok: boolean }> {
  return boCall("orga-venue-save", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export interface BoArtistVenueResponse {
  placement: {
    id: string;
    venue_id: string;
    venue_zone_id: string | null;
    status: "proposed" | "confirmed" | "question";
  } | null;
  venue: {
    id: string;
    name: string;
    address: string;
    notes: string;
  } | null;
  zone: { id: string; name: string; description: string } | null;
  facts: BoVenueFact[];
  referent: { id: string; full_name: string; email: string; phone: string } | null;
}

export function fetchArtistVenue(profileId: string): Promise<BoArtistVenueResponse> {
  return boCall("artist-venue-get", { method: "GET" }, { profileId });
}

export function respondToPlacement(
  placementId: string,
  decision: "confirmed" | "question"
): Promise<{ ok: boolean; placement: BoArtistVenueResponse["placement"] }> {
  return boCall("artist-placement-respond", {
    method: "POST",
    body: JSON.stringify({ placementId, decision }),
  });
}

export interface BoConcertSlot {
  id: string;
  day_code: "sat" | "sun";
  start_time: string;
  end_time: string;
  taken: boolean;
  isMine: boolean;
  booking: {
    id: string;
    status: "chosen" | "validated";
    ensembleName: string | null;
  } | null;
}

export interface BoConcertSlotsResponse {
  edition: { id: string; year: number; label: string };
  myApplicationId: string | null;
  slots: BoConcertSlot[];
  unbookedEnsembles: Array<{ applicationId: string; displayName: string }>;
}

export function fetchConcertSlots(profileId?: string): Promise<BoConcertSlotsResponse> {
  return boCall("concert-slots-list", { method: "GET" }, profileId ? { profileId } : undefined);
}

export function bookConcertSlot(slotId: string, applicationId: string): Promise<{ ok: boolean }> {
  return boCall("concert-slot-book", {
    method: "POST",
    body: JSON.stringify({ slotId, applicationId }),
  });
}

export function decideConcertBooking(
  bookingId: string,
  decision: "validated" | "refused"
): Promise<{ ok: boolean }> {
  return boCall("orga-concert-decide", {
    method: "POST",
    body: JSON.stringify({ bookingId, decision }),
  });
}

// =============================================================================
// Phase 4 — Matériel, Bon de commande Ville, Référent, Jour J & Retours
// =============================================================================

export interface BoEquipmentItem {
  id: string;
  code: string;
  city_ref?: string;
  label: string;
  dimensions: string;
  city_stock: number;
  sort_order: number;
  active: boolean;
}

export interface BoArbitrationLine {
  code: string;
  cityRef: string;
  label: string;
  cityStock: number;
  requestedTotal: number;
  grantedTotal: number;
  exceedsStock: boolean;
  remainingToAllocate: number;
}

export interface BoOrderFormMeta {
  organizationName: string;
  responsibleName: string;
  responsiblePhone: string;
  responsibleEmail: string;
  delegateName: string;
  delegatePhone: string;
  delegateEmail: string;
  prefectureNumber: string;
  billingAddress: string;
  insuranceNumber: string;
  eventName: string;
  eventLocation: string;
  eventHoursStart: string;
  eventHoursEnd: string;
  recipientEmail: string;
  comments?: string;
  deliveryPoints: Record<string, { label: string; storageAddress: string }>;
}

export interface BoMatrixDeliveryPoint {
  deliveryPoint: string;
  venues: Array<{
    venueId: string;
    venueName: string;
    address: string;
    deliveryPoint: string;
    referentName: string;
    referentEmail: string;
    rows: Array<{
      kind: "artist" | "collective";
      id: string;
      label: string;
      items: Record<string, number>;
      notes?: string;
    }>;
    subtotals: Record<string, number>;
  }>;
  totals: Record<string, number>;
}

export interface BoOrgaEquipmentOverview {
  edition: {
    id: string;
    year: number;
    label: string;
    delivery_date?: string | null;
    festival_day1_date?: string | null;
    festival_day2_date?: string | null;
    return_date?: string | null;
    order_form_meta?: Partial<BoOrderFormMeta> | null;
  };
  catalog: BoEquipmentItem[];
  venues: Array<{
    id: string;
    name: string;
    address: string;
    deliveryPoint: string;
    referentName: string;
    referentEmail: string;
  }>;
  requests: Array<{
    id: string;
    application_id: string;
    artistName: string;
    venueId: string | null;
    venueName: string;
    deliveryPoint: string;
    mode: string;
    requested_items: Record<string, number>;
    granted_items: Record<string, number> | null;
    needs_electricity: boolean;
    comment: string;
  }>;
  venueAllocations: Array<{
    id: string;
    venueId: string;
    venueName: string;
    deliveryPoint: string;
    label: string;
    items: Record<string, number>;
    notes: string;
  }>;
  arbitration: {
    lines: BoArbitrationLine[];
    overStock: BoArbitrationLine[];
    okItems: BoArbitrationLine[];
    hasAnyOverGrant: boolean;
  };
  matrix: {
    deliveryPoints: BoMatrixDeliveryPoint[];
    grandTotals: Record<string, number>;
  };
  order: {
    id: string;
    status: "draft" | "frozen" | "sent";
    frozen_at: string | null;
    sent_at: string | null;
    recipient_email: string;
  } | null;
}

export interface BoArtistEquipmentResponse {
  edition: { id: string; year: number; label: string; equipment_close_at: string | null };
  applicationId: string | null;
  catalog: BoEquipmentItem[];
  request: {
    id: string;
    mode: "same" | "none" | "custom";
    requested_items: Record<string, number>;
    granted_items: Record<string, number> | null;
    needs_electricity: boolean;
    comment: string;
    submitted_at: string | null;
  } | null;
  venueName: string;
  referentName: string;
}

export function fetchArtistEquipment(profileId?: string): Promise<BoArtistEquipmentResponse> {
  return boCall("artist-equipment-get", { method: "GET" }, profileId ? { profileId } : undefined);
}

export function saveArtistEquipment(payload: {
  applicationId: string;
  mode: "same" | "none" | "custom";
  requestedItems: Record<string, number>;
  needsElectricity: boolean;
  comment: string;
}): Promise<{ ok: boolean }> {
  return boCall("artist-equipment-save", { method: "POST", body: JSON.stringify(payload) });
}

export function fetchOrgaEquipmentOverview(): Promise<BoOrgaEquipmentOverview> {
  return boCall("orga-equipment-overview", { method: "GET" });
}

export function saveOrgaEquipmentCatalogItem(payload: {
  id?: string;
  city_ref?: string;
  label: string;
  dimensions: string;
  city_stock: number;
  active?: boolean;
}): Promise<{ ok: boolean; item: BoEquipmentItem }> {
  return boCall("orga-equipment-catalog-save", { method: "POST", body: JSON.stringify(payload) });
}

export function saveOrgaEquipmentGrant(
  requestId: string,
  grantedItems: Record<string, number>
): Promise<{ ok: boolean }> {
  return boCall("orga-equipment-grant", {
    method: "POST",
    body: JSON.stringify({ requestId, grantedItems }),
  });
}

export function saveOrgaVenueAllocation(payload: {
  id?: string;
  venueId: string;
  label: string;
  items: Record<string, number>;
  notes?: string;
}): Promise<{ ok: boolean }> {
  return boCall("orga-venue-allocation-save", { method: "POST", body: JSON.stringify(payload) });
}

export function deleteOrgaVenueAllocation(id: string): Promise<{ ok: boolean }> {
  return boCall("orga-venue-allocation-delete", { method: "POST", body: JSON.stringify({ id }) });
}

export function updateOrgaVenueDeliveryPoint(
  venueId: string,
  deliveryPoint: string
): Promise<{ ok: boolean }> {
  return boCall("orga-venue-delivery-point", {
    method: "POST",
    body: JSON.stringify({ venueId, deliveryPoint }),
  });
}

export function freezeOrgaEquipmentOrder(): Promise<{ ok: boolean }> {
  return boCall("orga-equipment-freeze", { method: "POST", body: JSON.stringify({}) });
}

export function saveOrgaOrderMeta(meta: Partial<BoOrderFormMeta>): Promise<{ ok: boolean; meta: BoOrderFormMeta }> {
  return boCall("orga-order-meta-save", { method: "POST", body: JSON.stringify({ meta }) });
}

export function sendOrgaOrderToCity(
  recipientEmail?: string
): Promise<{ ok: boolean; filename: string; simulated: boolean }> {
  return boCall("orga-order-send", {
    method: "POST",
    body: JSON.stringify({ recipientEmail }),
  });
}

export async function downloadOrgaOrderPdf(point: string = "all"): Promise<void> {
  const qs = new URLSearchParams({ action: "orga-order-pdf", point });
  const res = await apiFetch(`/api/bo?${qs.toString()}`, {
    method: "GET",
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error("Impossible de générer le PDF de commande.");
  }
  const blob = await res.blob();
  const disp = res.headers.get("Content-Disposition") || "";
  const match = disp.match(/filename="([^"]+)"/);
  const filename = match ? match[1] : `MATERIEL_1HALL1ARTISTE_${point}.pdf`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface BoHandoverRecord {
  id: string;
  phase: "delivery" | "pickup" | "return";
  status: "pending" | "artist_declared" | "confirmed" | "discrepancy" | "resolved";
  items_expected: Record<string, number>;
  items_actual: Record<string, number>;
  artist_declared_at: string | null;
  artist_note: string;
  referent_confirmed_at: string | null;
  discrepancy_type: string | null;
  discrepancy_note: string;
}

export interface BoReferentOverview {
  edition: {
    id: string;
    year: number;
    label: string;
    delivery_date?: string | null;
    festival_day1_date?: string | null;
    festival_day2_date?: string | null;
  };
  catalog: BoEquipmentItem[];
  venues: Array<{
    id: string;
    name: string;
    address: string;
    deliveryPoint: string;
    expectedTotals: Record<string, number>;
    collectiveAllocations: Array<{ id: string; label: string; items: Record<string, number> }>;
    delivery: BoHandoverRecord | null;
    artists: Array<{
      applicationId: string;
      artistName: string;
      expectedItems: Record<string, number>;
      pickup: BoHandoverRecord | null;
      returnHandover: BoHandoverRecord | null;
    }>;
  }>;
}

export function fetchReferentOverview(): Promise<BoReferentOverview> {
  return boCall("referent-overview", { method: "GET" });
}

export function confirmReferentHandover(payload: {
  venueId: string;
  applicationId?: string | null;
  phase: "delivery" | "pickup" | "return";
  status: "confirmed" | "discrepancy";
  itemsExpected?: Record<string, number>;
  itemsActual?: Record<string, number>;
  discrepancyType?: "missing" | "damaged" | "other";
  discrepancyNote?: string;
  discrepancyPhotoDataUrl?: string;
}): Promise<{ ok: boolean; handover: BoHandoverRecord }> {
  return boCall("referent-confirm", { method: "POST", body: JSON.stringify(payload) });
}

export interface BoArtistJourJResponse {
  edition: {
    id: string;
    year: number;
    label: string;
    festival_day1_date?: string | null;
    festival_day2_date?: string | null;
  };
  catalog: BoEquipmentItem[];
  applicationId: string | null;
  venue: { id: string; name: string; address: string } | null;
  referent: { fullName: string; phone: string; email: string } | null;
  grantedItems: Record<string, number>;
  pickup: BoHandoverRecord | null;
  returnHandover: BoHandoverRecord | null;
}

export function fetchArtistJourJ(profileId?: string): Promise<BoArtistJourJResponse> {
  return boCall("artist-jourj-get", { method: "GET" }, profileId ? { profileId } : undefined);
}

export function declareArtistJourJ(payload: {
  applicationId: string;
  phase: "pickup" | "return";
  artistNote?: string;
}): Promise<{ ok: boolean; handover: BoHandoverRecord }> {
  return boCall("artist-jourj-declare", { method: "POST", body: JSON.stringify(payload) });
}

export interface BoOrgaReturnsOverview {
  edition: { id: string; year: number; label: string; return_date?: string | null };
  totalExpectedPieces: number;
  returnedPieces: number;
  openDiscrepanciesCount: number;
  discrepancies: Array<{
    id: string;
    venueId: string;
    venueName: string;
    artistName: string;
    phase: string;
    status: string;
    discrepancyType: string;
    discrepancyNote: string;
    artistNote: string;
    photoUrl: string | null;
    resolvedAt: string | null;
  }>;
  cleanVenues: Array<{ id: string; name: string; referentName: string }>;
}

export function fetchOrgaReturnsOverview(): Promise<BoOrgaReturnsOverview> {
  return boCall("orga-returns-overview", { method: "GET" });
}

export function resolveOrgaReturnDiscrepancy(handoverId: string): Promise<{ ok: boolean }> {
  return boCall("orga-return-resolve", { method: "POST", body: JSON.stringify({ handoverId }) });
}

export function sendOrgaReturnsReport(payload: {
  recipientEmail?: string;
  comment?: string;
}): Promise<{ ok: boolean; simulated: boolean }> {
  return boCall("orga-returns-send-report", { method: "POST", body: JSON.stringify(payload) });
}

// =============================================================================
// Phase 5 — Préparer l'installation (J-30), récap J-7 & Feuille de hall
// =============================================================================

export interface BoChecklistItem {
  id: string;
  application_id: string;
  venue_fact_id: string | null;
  label: string;
  details: string;
  checked: boolean;
  checked_at: string | null;
  orga_reviewed: boolean;
  sort_order: number;
}

export interface BoOrgaPrepOverview {
  edition: {
    id: string;
    year: number;
    label: string;
    prep_j30_at: string | null;
    festival_day1_date: string | null;
    festival_day2_date: string | null;
  };
  venues: Array<{
    id: string;
    name: string;
    address: string;
    referentName: string;
    factsCount: number;
    artists: Array<{
      applicationId: string;
      artistName: string;
      discipline: string;
      needsElectricity: boolean;
      nightStorageNeeded: boolean;
      items: BoChecklistItem[];
      checkedCount: number;
      totalCount: number;
      reviewed: boolean;
    }>;
  }>;
}

export interface BoArtistPrepResponse {
  edition: {
    id: string;
    year: number;
    label: string;
    festival_day1_date: string | null;
    festival_day2_date: string | null;
  };
  applicationId: string | null;
  daysMode?: string;
  venue: { id: string; name: string; address: string; zoneName: string } | null;
  referent: { fullName: string; phone: string; email: string } | null;
  neighbors: string[];
  items: BoChecklistItem[];
  equipmentSummary: string[];
}

export interface BoHallSheetResponse {
  edition: {
    year: number;
    label: string;
    delivery_date: string | null;
    festival_day1_date: string | null;
    festival_day2_date: string | null;
  };
  venue: {
    id: string;
    name: string;
    address: string;
    deliveryPoint: string;
    notes: string;
  };
  referent: { fullName: string; phone: string; email: string } | null;
  facts: Array<{
    id: string;
    category: string;
    label: string;
    details: string;
    requiresElectricity: boolean;
  }>;
  artists: Array<{
    applicationId: string;
    artistName: string;
    discipline: string;
    zoneName: string;
    daysMode: string;
    phone: string;
    equipment: string[];
    checklistDone: number;
    checklistTotal: number;
  }>;
  collective: Array<{ label: string; equipment: string[] }>;
}

export function fetchOrgaPrepOverview(): Promise<BoOrgaPrepOverview> {
  return boCall("orga-prep-overview", { method: "GET" });
}

export function generateOrgaPrepChecklists(payload: {
  venueId?: string;
  markReviewed?: boolean;
}): Promise<{ ok: boolean; generatedCount: number; reviewedCount: number }> {
  return boCall("orga-prep-generate", { method: "POST", body: JSON.stringify(payload) });
}

export function saveOrgaPrepItem(payload: {
  id?: string;
  applicationId?: string;
  label: string;
  details?: string;
}): Promise<{ ok: boolean; item: BoChecklistItem }> {
  return boCall("orga-prep-item-save", { method: "POST", body: JSON.stringify(payload) });
}

export function deleteOrgaPrepItem(id: string): Promise<{ ok: boolean }> {
  return boCall("orga-prep-item-delete", { method: "POST", body: JSON.stringify({ id }) });
}

export function fetchArtistPrep(profileId?: string): Promise<BoArtistPrepResponse> {
  return boCall("artist-prep-get", { method: "GET" }, profileId ? { profileId } : undefined);
}

export function toggleArtistPrepItem(
  itemId: string,
  checked: boolean
): Promise<{ ok: boolean; item: BoChecklistItem; allDone: boolean }> {
  return boCall("artist-prep-toggle", { method: "POST", body: JSON.stringify({ itemId, checked }) });
}

export function fetchHallSheet(venueId: string): Promise<BoHallSheetResponse> {
  return boCall("hall-sheet-get", { method: "GET" }, { venueId });
}

// =============================================================================
// Phase 6 — Messagerie unifiée artiste ↔ orga & e-mails entrants
// =============================================================================

export interface BoMessageItem {
  id: string;
  conversation_id: string;
  author_role: "artist" | "orga" | "referent" | "system" | "assistant";
  source: "app" | "email";
  context_screen: string;
  subject: string;
  body: string;
  external_email_url: string | null;
  created_at: string;
}

export interface BoConversationSummary {
  id: string;
  artistProfileId: string | null;
  title: string;
  discipline: string;
  unassignedEmail: string | null;
  unreadByOrga: number;
  lastMessageAt: string;
  lastSnippet: string;
  lastSource: string;
}

export function fetchArtistMessages(profileId?: string): Promise<{
  conversation: { id: string; unread_by_artist: number };
  messages: BoMessageItem[];
}> {
  return boCall("artist-messages-get", { method: "GET" }, profileId ? { profileId } : undefined);
}

export function sendArtistMessage(payload: {
  profileId?: string;
  body: string;
  contextScreen?: string;
}): Promise<{ ok: boolean; message: BoMessageItem }> {
  return boCall("artist-message-send", { method: "POST", body: JSON.stringify(payload) });
}

export function fetchOrgaConversations(): Promise<{
  conversations: BoConversationSummary[];
  totalUnread: number;
  unassignedCount: number;
  profiles: Array<{ id: string; displayName: string; discipline: string }>;
}> {
  return boCall("orga-conversations-list", { method: "GET" });
}

export function fetchOrgaConversation(params: {
  conversationId?: string;
  profileId?: string;
}): Promise<{
  conversation: { id: string; artist_profile_id: string | null; unassigned_email: string | null };
  messages: BoMessageItem[];
}> {
  const query: Record<string, string> = {};
  if (params.conversationId) query.conversationId = params.conversationId;
  if (params.profileId) query.profileId = params.profileId;
  return boCall("orga-conversation-get", { method: "GET" }, query);
}

export function sendOrgaMessage(payload: {
  conversationId: string;
  body: string;
  sendEmailCopy?: boolean;
}): Promise<{ ok: boolean; message: BoMessageItem; emailSent: boolean }> {
  return boCall("orga-message-send", { method: "POST", body: JSON.stringify(payload) });
}

export function assignOrgaConversation(
  conversationId: string,
  artistProfileId: string
): Promise<{ ok: boolean; conversationId: string }> {
  return boCall("orga-conversation-assign", {
    method: "POST",
    body: JSON.stringify({ conversationId, artistProfileId }),
  });
}

export function importInboundEmail(payload: {
  from: string;
  subject?: string;
  body: string;
}): Promise<{ ok: boolean; matched: boolean; conversationId: string }> {
  return boCall("inbound-email", { method: "POST", body: JSON.stringify(payload) });
}
