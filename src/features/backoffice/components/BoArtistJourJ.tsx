// V4-JourJ (L4.6) — Écran Jour J artiste : matériel accordé, référent du hall,
// déclaration « J'ai récupéré mon matériel », « J'ai tout rendu », et note d'échange entre artistes.

import React, { useCallback, useEffect, useState } from "react";
import {
  declareArtistJourJ,
  fetchArtistJourJ,
  type BoArtistJourJResponse,
} from "../client/boClient";

interface BoArtistJourJProps {
  profileId?: string;
  onOpenEquipment?: () => void;
}

export const BoArtistJourJ: React.FC<BoArtistJourJProps> = ({ profileId, onOpenEquipment }) => {
  const [data, setData] = useState<BoArtistJourJResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [artistNote, setArtistNote] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchArtistJourJ(profileId);
      setData(res);
      setArtistNote(res.returnHandover?.artist_note || res.pickup?.artist_note || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger votre suivi Jour J.");
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDeclare = async (phase: "pickup" | "return") => {
    if (!data?.applicationId) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await declareArtistJourJ({
        applicationId: data.applicationId,
        phase,
        artistNote: artistNote.trim(),
      });
      setFeedback(
        phase === "pickup"
          ? "Récupération déclarée ! Votre référent est informé."
          : "Restitution déclarée ! Merci, votre référent va valider le retour."
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Déclaration impossible.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="bo-card">
        <p className="bo-muted" style={{ margin: 0 }}>Chargement du suivi Jour J…</p>
      </div>
    );
  }

  if (!data?.applicationId) {
    return (
      <div className="bo-card">
        <h2 className="bo-h2">Jour J</h2>
        <p className="bo-muted">Votre espace Jour J s&apos;activera dès que votre candidature sera retenue.</p>
      </div>
    );
  }

  const itemsList = Object.entries(data.grantedItems).filter(([, q]) => q > 0);

  return (
    <div className="bo-stack">
      <div className="bo-card bo-stack">
        <div className="bo-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <h2 className="bo-h2" style={{ margin: 0 }}>Mon matériel — Jour J</h2>
          {onOpenEquipment && (
            <button type="button" className="bo-btn bo-btn-ghost" onClick={onOpenEquipment}>
              Modifier ma demande
            </button>
          )}
        </div>

        {data.venue ? (
          <p style={{ margin: 0 }}>
            <strong>Lieu :</strong> {data.venue.name}
            {data.referent ? (
              <>
                {" · "}
                <strong>Référent :</strong> {data.referent.fullName}
                {data.referent.phone ? ` (${data.referent.phone})` : ""}
              </>
            ) : null}
          </p>
        ) : (
          <p className="bo-muted" style={{ margin: 0 }}>Votre lieu sera affiché dès votre placement.</p>
        )}

        {itemsList.length === 0 ? (
          <p className="bo-muted" style={{ margin: 0 }}>Aucun matériel Ville demandé pour l&apos;instant.</p>
        ) : (
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {itemsList.map(([code, qty]) => {
              const cat = data.catalog.find((c) => c.code === code);
              return (
                <li key={code} style={{ marginBottom: 4 }}>
                  <strong>{qty} ×</strong> {cat ? cat.label : code}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {data.venue && (
        <div className="bo-card bo-stack">
          <h3 className="bo-h3" style={{ margin: 0 }}>Déclarer au référent</h3>

          <div>
            <label className="bo-label" htmlFor="bo-jourj-note">
              Note ou prêt entre artistes (facultatif)
            </label>
            <input
              id="bo-jourj-note"
              className="bo-input"
              value={artistNote}
              onChange={(e) => setArtistNote(e.target.value)}
              placeholder="Ex. 1 grille prêtée à Inès"
            />
          </div>

          {error && <div className="bo-banner bo-banner-error">{error}</div>}
          {feedback && <div className="bo-banner bo-banner-ok">{feedback}</div>}

          <div className="bo-row" style={{ gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              className={`bo-btn ${data.pickup ? "bo-btn-secondary" : "bo-btn-primary"}`}
              style={{ flex: 1, minWidth: 160 }}
              disabled={busy}
              onClick={() => handleDeclare("pickup")}
            >
              {data.pickup?.status === "confirmed"
                ? "Récupération confirmée"
                : data.pickup
                ? "Récupération déclarée ✓"
                : "J'ai récupéré mon matériel"}
            </button>
            <button
              type="button"
              className={`bo-btn ${data.returnHandover ? "bo-btn-secondary" : "bo-btn-primary"}`}
              style={{ flex: 1, minWidth: 160 }}
              disabled={busy}
              onClick={() => handleDeclare("return")}
            >
              {data.returnHandover?.status === "confirmed"
                ? "Retour confirmé"
                : data.returnHandover
                ? "Retour déclaré ✓"
                : "J'ai tout rendu"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
