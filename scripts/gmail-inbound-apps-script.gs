/**
 * L6.2 — Pont Gmail gratuit (Google Apps Script) vers la messagerie unifiée 1 Hall 1 Artiste.
 *
 * Installation (2 minutes, 1 seule fois) :
 * 1. Ouvrir https://script.google.com avec le compte Gmail du Collectif.
 * 2. Créer un nouveau projet et coller ce script.
 * 3. Dans Paramètres du projet → Propriétés du script, ajouter :
 *    - BO_INBOUND_URL    = https://1hall1artiste.vercel.app/api/bo?action=inbound-email
 *    - BO_INBOUND_SECRET = (même valeur que BO_INBOUND_SECRET dans Vercel)
 * 4. Créer un déclencheur horaire (ou toutes les 10 min) sur `syncArtistRepliesToBackoffice`.
 *
 * Seuls les fils portant le libellé Gmail `1H1A-2027` (filtre Gmail simple) sont remontés,
 * puis marqués `1H1A-2027-Sync` pour ne jamais être traités deux fois.
 */

function syncArtistRepliesToBackoffice() {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty("BO_INBOUND_URL");
  var secret = props.getProperty("BO_INBOUND_SECRET");
  if (!url || !secret) throw new Error("BO_INBOUND_URL et BO_INBOUND_SECRET requis.");

  var syncedLabel = GmailApp.getUserLabelByName("1H1A-2027-Sync") || GmailApp.createLabel("1H1A-2027-Sync");
  var threads = GmailApp.search("label:1H1A-2027 -label:1H1A-2027-Sync", 0, 20);

  for (var i = 0; i < threads.length; i++) {
    var thread = threads[i];
    var msgs = thread.getMessages();
    for (var j = 0; j < msgs.length; j++) {
      var m = msgs[j];
      var payload = {
        from: m.getFrom(),
        subject: m.getSubject(),
        body: m.getPlainBody(),
        messageId: m.getId(),
        emailUrl: thread.getPermalink(),
      };
      var resp = UrlFetchApp.fetch(url, {
        method: "post",
        contentType: "application/json",
        headers: { "x-bo-inbound-secret": secret },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true,
      });
      if (resp.getResponseCode() >= 400) {
        Logger.log("Erreur sync " + m.getId() + ": " + resp.getContentText());
      }
    }
    thread.addLabel(syncedLabel);
  }
}
