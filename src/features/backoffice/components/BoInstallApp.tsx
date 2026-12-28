// L2.3 & L2.4 — Écran « Vous êtes retenu·e : installer l'appli » (maquette V4-Installer).
// Proposé uniquement quand l'artiste est retenu·e (jamais à la fin de la candidature).

import React, { useEffect, useState } from "react";
import { Check } from "lucide-react";
import {
  fetchVapidPublicKey,
  savePushSubscription,
  updateNotificationPreference,
  type BoEditionPublic,
} from "../client/boClient";
import {
  isIosDevice,
  isStandalonePwa,
  isWebPushSupported,
  urlBase64ToUint8Array,
} from "../utils/pushSupport";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface BoInstallAppProps {
  edition: BoEditionPublic | null;
  onContinueToSpace: () => void;
}

export function BoInstallApp({ edition, onContinueToSpace }: BoInstallAppProps) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState<boolean>(() => isStandalonePwa());
  const [pushStatus, setPushStatus] = useState<"idle" | "loading" | "enabled" | "denied" | "error">("idle");
  const [emailPrefSaved, setEmailPrefSaved] = useState<boolean>(false);
  const [message, setMessage] = useState<string | null>(null);

  const ios = isIosDevice();
  const editionYear = edition?.year ?? 2027;

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function handleInstallClick() {
    setMessage(null);
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    if (ios) {
      setMessage("Sur iPhone : touchez le bouton Partager en bas de Safari, puis « Sur l'écran d'accueil ».");
    } else {
      setMessage("Ouvrez le menu de votre navigateur puis touchez « Installer l'application » ou « Ajouter à l'écran d'accueil ».");
    }
  }

  async function handleEnablePush() {
    setMessage(null);
    if (!isWebPushSupported()) {
      setMessage("Les notifications push ne sont pas disponibles sur ce navigateur. Vous recevrez vos rappels par e-mail.");
      setPushStatus("error");
      return;
    }

    setPushStatus("loading");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setPushStatus("denied");
        setMessage("Notifications refusées. Les rappels partiront par e-mail.");
        return;
      }

      const { publicKey } = await fetchVapidPublicKey();
      const vapidKey = publicKey || (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined);
      if (!vapidKey) {
        setPushStatus("error");
        setMessage("Notifications push bientôt actives (clé serveur en cours de configuration). Les rappels partiront par e-mail en attendant.");
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      const sub =
        existing ||
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidKey).buffer as ArrayBuffer,
        }));

      const json = sub.toJSON();
      if (!sub.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error("Abonnement push incomplet.");
      }

      await savePushSubscription({
        endpoint: sub.endpoint,
        keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      });
      setPushStatus("enabled");
      setEmailPrefSaved(false);
    } catch (err) {
      setPushStatus("error");
      setMessage(err instanceof Error ? err.message : "Impossible d'activer les notifications.");
    }
  }

  async function handlePreferEmail() {
    setMessage(null);
    try {
      await updateNotificationPreference("email");
      setEmailPrefSaved(true);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Impossible d'enregistrer votre préférence.");
    }
  }

  return (
    <>
      <header className="bo-top">
        <span className="bo-h" style={{ fontSize: 18, fontWeight: 700 }}>
          1 Hall 1 Artiste
        </span>
      </header>

      <main style={{ padding: "24px 20px", display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8 }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              background: "#dcf1e1",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            aria-hidden="true"
          >
            <Check size={26} color="#1e6b34" strokeWidth={2.5} />
          </div>
          <h1 className="bo-h" style={{ margin: 0, fontSize: 26, fontWeight: 600 }}>
            Vous êtes retenu·e !
          </h1>
          <div style={{ fontSize: 15, lineHeight: 1.45, color: "#3d4459" }}>
            Bienvenue dans l'édition {editionYear}, les 19 et 20 septembre. Votre lieu vous sera proposé ici début
            avril.
          </div>
        </div>

        {/* Carte installation + notifications */}
        <div className="bo-list" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <strong style={{ fontSize: 17 }}>Recevez vos rappels sur ce téléphone</strong>
            <span style={{ fontSize: 15, lineHeight: 1.45, color: "#3d4459" }}>
              L'appli vous prévient quand il y a quelque chose à faire : votre lieu, votre matériel, la préparation, le
              jour J. Rien d'autre.
            </span>
          </div>

          <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
            <span
              style={{
                width: 26,
                height: 26,
                borderRadius: 13,
                background: "#1a2138",
                color: "#ffffff",
                fontSize: 13,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              1
            </span>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, flexGrow: 1 }}>
              <button
                type="button"
                className="bo-btn bo-btn-p"
                disabled={installed}
                onClick={() => void handleInstallClick()}
              >
                {installed ? "Appli installée" : "Installer l'appli"}
              </button>
              <span className="bo-hint">
                Sur iPhone : touchez Partager, puis « Sur l'écran d'accueil ».
              </span>
            </div>
          </div>

          <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
            <span
              style={{
                width: 26,
                height: 26,
                borderRadius: 13,
                background: "#1a2138",
                color: "#ffffff",
                fontSize: 13,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              2
            </span>
            <button
              type="button"
              className="bo-btn bo-btn-s"
              style={{ flexGrow: 1 }}
              disabled={pushStatus === "loading" || pushStatus === "enabled"}
              onClick={() => void handleEnablePush()}
            >
              {pushStatus === "enabled"
                ? "Notifications activées"
                : pushStatus === "loading"
                ? "Activation…"
                : "Activer les notifications"}
            </button>
          </div>
        </div>

        {message && <div className="bo-alert-error" role="status">{message}</div>}
        {emailPrefSaved && (
          <div className="bo-alert-ok" role="status">
            C'est noté : vous recevrez uniquement vos rappels par e-mail.
          </div>
        )}

        {/* Exemple de rappel */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span className="bo-k">Exemple de rappel</span>
          <div
            style={{
              display: "flex",
              gap: 12,
              padding: "12px 14px",
              borderRadius: 16,
              background: "#ffffff",
              boxShadow: "0 4px 16px rgba(26,33,56,0.12)",
            }}
          >
            <div
              className="bo-h"
              style={{
                width: 38,
                height: 38,
                borderRadius: 9,
                background: "#1a2138",
                color: "#ff9d6e",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 700,
                fontSize: 15,
                flexShrink: 0,
              }}
            >
              1H
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 2, flexGrow: 1 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <strong style={{ fontSize: 14 }}>1 Hall 1 Artiste</strong>
                <span className="bo-hint" style={{ fontSize: 12 }}>maintenant</span>
              </div>
              <span style={{ fontSize: 14, lineHeight: 1.35 }}>
                Votre lieu est choisi : 8 quai Turenne. Confirmez en un clic.
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
          <button type="button" className="bo-link" onClick={() => void handlePreferEmail()}>
            Je préfère recevoir les rappels par e-mail
          </button>
          <button
            type="button"
            className="bo-link"
            style={{ fontWeight: 600 }}
            onClick={onContinueToSpace}
          >
            Aller à mon espace →
          </button>
        </div>
      </main>
    </>
  );
}
