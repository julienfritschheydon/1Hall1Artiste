// Routeur multiplexé du back-office 2027 (1 Hall 1 Artiste).
// Respecte le budget de 12 fonctions serverless Vercel Hobby (vercelFunctionBudget.test.ts).
// Toutes les actions sont routées via `?action=...` vers les handlers dans `api/_bo/`.

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { alertApiError } from "./_alert-email.js";
import {
  handleApplicationGet,
  handleApplicationSave,
  handlePhotoUpload,
} from "./_bo/applicationHandlers.js";
import {
  handleAuthMe,
  handleEditionPublic,
  handleEmailRecovery,
  handleLogout,
  handleRequestCode,
  handleVerifyCode,
} from "./_bo/authHandlers.js";
import {
  handleConcertSlotBook,
  handleConcertSlotsList,
  handleOrgaConcertDecide,
} from "./_bo/concertHandlers.js";
import {
  handleArtistHome,
  handleOrgaHome,
  handleOrgaTaskRemind,
  handleOrgaWorkflowList,
  handleOrgaWorkflowSave,
  handleOrgaWorkflowTest,
} from "./_bo/dashboardHandlers.js";
import {
  handlePreferencesUpdate,
  handlePushSubscribe,
  handlePushUnsubscribe,
  handlePushVapidKey,
} from "./_bo/pushHandlers.js";
import {
  handleArtistEquipmentGet,
  handleArtistEquipmentSave,
  handleEquipmentCatalog,
  handleOrgaEquipmentCatalogSave,
  handleOrgaEquipmentFreeze,
  handleOrgaEquipmentGrant,
  handleOrgaEquipmentOverview,
  handleOrgaVenueAllocationDelete,
  handleOrgaVenueAllocationSave,
  handleOrgaVenueDeliveryPoint,
} from "./_bo/equipmentHandlers.js";
import {
  handleArtistJourJDeclare,
  handleArtistJourJGet,
  handleOrgaReturnResolve,
  handleOrgaReturnsOverview,
  handleOrgaReturnsSendReport,
  handleReferentConfirm,
  handleReferentOverview,
} from "./_bo/handoverHandlers.js";
import {
  handleArtistMessageSend,
  handleArtistMessagesGet,
  handleInboundEmail,
  handleOrgaConversationAssign,
  handleOrgaConversationGet,
  handleOrgaConversationsList,
  handleOrgaMessageSend,
} from "./_bo/messagingHandlers.js";
import {
  handleOrgaOrderMetaSave,
  handleOrgaOrderPdf,
  handleOrgaOrderSend,
} from "./_bo/orderHandlers.js";
import {
  handleArtistPrepGet,
  handleArtistPrepToggle,
  handleHallSheetGet,
  handleOrgaPrepGenerate,
  handleOrgaPrepItemDelete,
  handleOrgaPrepItemSave,
  handleOrgaPrepOverview,
} from "./_bo/prepHandlers.js";
import {
  handleArtistPlacementRespond,
  handleArtistVenueGet,
  handleOrgaPlacementList,
  handleOrgaPlacementPropose,
  handleOrgaVenueSave,
  handleOrgaVenuesList,
} from "./_bo/placementHandlers.js";
import {
  handleOrgaSelectionAnnounce,
  handleOrgaSelectionDecide,
  handleOrgaSelectionList,
} from "./_bo/selectionHandlers.js";
import { handleCronTick } from "./_bo/workflowEngine.js";
import { BoHttpError } from "./_bo/types.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  const action = String(Array.isArray(req.query.action) ? req.query.action[0] : req.query.action || "").trim();

  try {
    switch (action) {
      case "edition-public":
        return await handleEditionPublic(req, res);
      case "auth-request-code":
        return await handleRequestCode(req, res);
      case "auth-verify-code":
        return await handleVerifyCode(req, res);
      case "auth-me":
        return await handleAuthMe(req, res);
      case "auth-logout":
        return await handleLogout(req, res);
      case "auth-email-recovery":
        return await handleEmailRecovery(req, res);
      case "application-get":
        return await handleApplicationGet(req, res);
      case "application-save":
        return await handleApplicationSave(req, res);
      case "application-photo-upload":
        return await handlePhotoUpload(req, res);
      case "cron-tick":
        return await handleCronTick(req, res);
      case "push-vapid-key":
        return await handlePushVapidKey(req, res);
      case "push-subscribe":
        return await handlePushSubscribe(req, res);
      case "push-unsubscribe":
        return await handlePushUnsubscribe(req, res);
      case "preferences-update":
        return await handlePreferencesUpdate(req, res);
      case "artist-home":
        return await handleArtistHome(req, res);
      case "orga-home":
        return await handleOrgaHome(req, res);
      case "orga-task-remind":
        return await handleOrgaTaskRemind(req, res);
      case "orga-workflow-list":
        return await handleOrgaWorkflowList(req, res);
      case "orga-workflow-save":
        return await handleOrgaWorkflowSave(req, res);
      case "orga-workflow-test":
        return await handleOrgaWorkflowTest(req, res);
      case "orga-selection-list":
        return await handleOrgaSelectionList(req, res);
      case "orga-selection-decide":
        return await handleOrgaSelectionDecide(req, res);
      case "orga-selection-announce":
        return await handleOrgaSelectionAnnounce(req, res);
      case "orga-venues-list":
        return await handleOrgaVenuesList(req, res);
      case "orga-venue-save":
        return await handleOrgaVenueSave(req, res);
      case "orga-placement-list":
        return await handleOrgaPlacementList(req, res);
      case "orga-placement-propose":
        return await handleOrgaPlacementPropose(req, res);
      case "artist-venue-get":
        return await handleArtistVenueGet(req, res);
      case "artist-placement-respond":
        return await handleArtistPlacementRespond(req, res);
      case "concert-slots-list":
        return await handleConcertSlotsList(req, res);
      case "concert-slot-book":
        return await handleConcertSlotBook(req, res);
      case "orga-concert-decide":
        return await handleOrgaConcertDecide(req, res);
      case "equipment-catalog":
        return await handleEquipmentCatalog(req, res);
      case "orga-equipment-catalog-save":
        return await handleOrgaEquipmentCatalogSave(req, res);
      case "artist-equipment-get":
        return await handleArtistEquipmentGet(req, res);
      case "artist-equipment-save":
        return await handleArtistEquipmentSave(req, res);
      case "orga-equipment-overview":
        return await handleOrgaEquipmentOverview(req, res);
      case "orga-equipment-grant":
        return await handleOrgaEquipmentGrant(req, res);
      case "orga-venue-allocation-save":
        return await handleOrgaVenueAllocationSave(req, res);
      case "orga-venue-allocation-delete":
        return await handleOrgaVenueAllocationDelete(req, res);
      case "orga-venue-delivery-point":
        return await handleOrgaVenueDeliveryPoint(req, res);
      case "orga-equipment-freeze":
        return await handleOrgaEquipmentFreeze(req, res);
      case "orga-order-meta-save":
        return await handleOrgaOrderMetaSave(req, res);
      case "orga-order-pdf":
        return await handleOrgaOrderPdf(req, res);
      case "orga-order-send":
        return await handleOrgaOrderSend(req, res);
      case "referent-overview":
        return await handleReferentOverview(req, res);
      case "referent-confirm":
        return await handleReferentConfirm(req, res);
      case "artist-jourj-get":
        return await handleArtistJourJGet(req, res);
      case "artist-jourj-declare":
        return await handleArtistJourJDeclare(req, res);
      case "orga-returns-overview":
        return await handleOrgaReturnsOverview(req, res);
      case "orga-return-resolve":
        return await handleOrgaReturnResolve(req, res);
      case "orga-returns-send-report":
        return await handleOrgaReturnsSendReport(req, res);
      case "orga-prep-overview":
        return await handleOrgaPrepOverview(req, res);
      case "orga-prep-generate":
        return await handleOrgaPrepGenerate(req, res);
      case "orga-prep-item-save":
        return await handleOrgaPrepItemSave(req, res);
      case "orga-prep-item-delete":
        return await handleOrgaPrepItemDelete(req, res);
      case "artist-prep-get":
        return await handleArtistPrepGet(req, res);
      case "artist-prep-toggle":
        return await handleArtistPrepToggle(req, res);
      case "hall-sheet-get":
        return await handleHallSheetGet(req, res);
      case "artist-messages-get":
        return await handleArtistMessagesGet(req, res);
      case "artist-message-send":
        return await handleArtistMessageSend(req, res);
      case "orga-conversations-list":
        return await handleOrgaConversationsList(req, res);
      case "orga-conversation-get":
        return await handleOrgaConversationGet(req, res);
      case "orga-message-send":
        return await handleOrgaMessageSend(req, res);
      case "orga-conversation-assign":
        return await handleOrgaConversationAssign(req, res);
      case "inbound-email":
        return await handleInboundEmail(req, res);
      default:
        return res.status(404).json({ error: "Action inconnue", code: "UNKNOWN_ACTION" });
    }
  } catch (err) {
    if (err instanceof BoHttpError) {
      return res.status(err.status).json({ error: err.message, code: err.code });
    }
    console.error(`[bo] Erreur inattendue (${action}):`, err);
    await alertApiError({ route: "bo", action, error: err, req });
    return res.status(500).json({ error: "Une erreur est survenue.", code: "INTERNAL_ERROR" });
  }
}
