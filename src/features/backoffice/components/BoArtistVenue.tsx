// L3.4 — Écran « Mon lieu » côté artiste (maquette V4-Placement).
// Affiche le lieu proposé/confirmé, la zone, « Je confirme » / « J'ai une question »,
// les contraintes « Bon à savoir sur ce hall », et la carte Référent·e.

import React, { useEffect, useState } from "react";
import { Check } from "lucide-react";
import {
  fetchArtistVenue,
  respondToPlacement,
  type BoArtistVenueResponse,
} from "../client/boClient";

interface BoArtistVenueProps {
  profileId: string;
  onAskQuestion?: () => void;
}

export function BoArtistVenue({ profileId, onAskQuestion }: BoArtistVenueProps) {
  const [data, setData] = useState<BoArtistVenueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchArtistVenue(profileId)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Impossible de charger votre lieu.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  async function handleRespond(decision: "confirmed" | "question") {
    if (!data?.placement) return;
    setError(null);
    setSaving(true);
    try {
      const res = await respondToPlacement(data.placement.id, decision);
      setData((prev) => (prev ? { ...prev, placement: res.placement } : prev));
      if (decision === "question" && onAskQuestion) {
        onAskQuestion();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer votre réponse.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <span className="bo-hint">Chargement de votre lieu…</span>;
  if (error) return <div className="bo-alert-error" role="alert">{error}</div>;

  if (!data?.placement || !data.venue) {
    return (
      <section className="bo-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span className="bo-k">Mon lieu</span>
        <strong className="bo-h" style={{ fontSize: 22 }}>Placement en cours</strong>
        <span className="bo-hint">
          L'équipe vous proposera votre hall début avril. Vous recevrez une notification dès qu'il sera prêt.
        </span>
      </section>
    );
  }

  const isConfirmed = data.placement.status === "confirmed";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span className="bo-k">Vous exposez au</span>
        <h2 className="bo-h" style={{ margin: 0, fontSize: 28, fontWeight: 600 }}>
          {data.venue.name}
        </h2>
        {data.zone && (
          <span style={{ fontSize: 15, color: "#4a5d94" }}>Votre zone : {data.zone.name}</span>
        )}
      </div>

      {isConfirmed ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "12px 14px",
            borderRadius: 14,
            background: "#dcf1e1",
            color: "#1e6b34",
            fontWeight: 600,
            fontSize: 15,
          }}
        >
          <Check size={20} strokeWidth={2.5} aria-hidden="true" />
          Confirmé. Vos colocataires voient que vous venez.
        </div>
      ) : (
        <div className="bo-warn-box">
          <strong style={{ fontSize: 15 }}>Ce lieu vous convient-il ?</strong>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="bo-btn bo-btn-p"
              style={{ flex: 1 }}
              disabled={saving}
              onClick={() => void handleRespond("confirmed")}
            >
              Je confirme
            </button>
            <button
              type="button"
              className="bo-btn bo-btn-s"
              style={{ flex: 1 }}
              disabled={saving}
              onClick={() => void handleRespond("question")}
            >
              J'ai une question
            </button>
          </div>
          <span className="bo-hint" style={{ color: "#6b4a1e" }}>
            Sans réponse sous 7 jours, nous vous relançons.
          </span>
        </div>
      )}

      {data.facts.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span className="bo-k">Bon à savoir sur ce hall</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {data.facts.map((f) => (
              <span
                key={f.id}
                className="bo-pill"
                style={{ height: 30, background: "#fdecc8", color: "#6b4000" }}
              >
                {f.label}
              </span>
            ))}
          </div>
          <span className="bo-hint">
            Un mois avant, vous recevrez la liste de ce qu'il faut prévoir.
          </span>
        </div>
      )}

      {data.referent && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span className="bo-k">Votre référent·e</span>
          <div className="bo-list" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <div>
              <strong style={{ fontSize: 17 }}>{data.referent.full_name}</strong>
              <div className="bo-hint">Reçoit et récupère le matériel sur ce lieu</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 15 }}>
              {data.referent.phone && (
                <span>
                  <span style={{ color: "#5b6478", display: "inline-block", width: 64 }}>Tél.</span>
                  <strong>{data.referent.phone}</strong>
                </span>
              )}
              <span>
                <span style={{ color: "#5b6478", display: "inline-block", width: 64 }}>E-mail</span>
                <strong>{data.referent.email}</strong>
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
