// V4-Materiel (L4.2) — Demande de matériel artiste (mobilier livrable Ville de Nantes).

import React, { useCallback, useEffect, useState } from "react";
import {
  fetchArtistEquipment,
  saveArtistEquipment,
  type BoArtistEquipmentResponse,
} from "../client/boClient";

interface BoArtistEquipmentProps {
  profileId?: string;
  onBack?: () => void;
}

export const BoArtistEquipment: React.FC<BoArtistEquipmentProps> = ({ profileId, onBack }) => {
  const [data, setData] = useState<BoArtistEquipmentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"custom" | "none">("custom");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [needsElectricity, setNeedsElectricity] = useState(false);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchArtistEquipment(profileId);
      setData(res);
      if (res.request) {
        setMode(res.request.mode === "none" ? "none" : "custom");
        setQuantities(res.request.requested_items || {});
        setNeedsElectricity(Boolean(res.request.needs_electricity));
        setComment(res.request.comment || "");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger le matériel.");
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    void load();
  }, [load]);

  const setQty = (code: string, delta: number) => {
    setMode("custom");
    setQuantities((prev) => {
      const next = Math.max(0, Math.min(30, (prev[code] || 0) + delta));
      return { ...prev, [code]: next };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.applicationId) return;
    setSaving(true);
    setFeedback(null);
    setError(null);
    try {
      await saveArtistEquipment({
        applicationId: data.applicationId,
        mode,
        requestedItems: mode === "none" ? {} : quantities,
        needsElectricity,
        comment,
      });
      setFeedback("Demande enregistrée. Vous serez prévenu dès que la commande sera confirmée.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bo-card">
        <p className="bo-muted" style={{ margin: 0 }}>Chargement du catalogue matériel…</p>
      </div>
    );
  }

  if (!data?.applicationId) {
    return (
      <div className="bo-card">
        <h2 className="bo-h2">Matériel</h2>
        <p className="bo-muted">Déposez d&apos;abord votre candidature pour demander du matériel.</p>
        {onBack && (
          <button type="button" className="bo-btn bo-btn-secondary" onClick={onBack}>
            Retour à l&apos;accueil
          </button>
        )}
      </div>
    );
  }

  const granted = data.request?.granted_items;

  return (
    <form onSubmit={handleSubmit} className="bo-stack">
      <div className="bo-card">
        <div className="bo-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <h2 className="bo-h2" style={{ margin: 0 }}>Demander mon matériel</h2>
          {onBack && (
            <button type="button" className="bo-btn bo-btn-ghost" onClick={onBack}>
              Retour
            </button>
          )}
        </div>
        <p className="bo-muted" style={{ marginTop: 8, marginBottom: 0 }}>
          Mobilier prêté et livré par la Ville de Nantes
          {data.venueName ? ` pour votre lieu : ${data.venueName}` : ""}.
        </p>

        {granted && (
          <div className="bo-banner bo-banner-ok" style={{ marginTop: 12 }}>
            <strong>Matériel accordé par l&apos;équipe :</strong>{" "}
            {Object.entries(granted)
              .filter(([, q]) => q > 0)
              .map(([code, q]) => {
                const it = data.catalog.find((c) => c.code === code);
                return `${q} ${it ? it.label : code}`;
              })
              .join(", ") || "Aucun mobilier"}
          </div>
        )}
      </div>

      {/* Mode rapide */}
      <div className="bo-card bo-stack">
        <div className="bo-row" style={{ gap: 8 }}>
          <button
            type="button"
            className={`bo-btn ${mode === "custom" ? "bo-btn-primary" : "bo-btn-secondary"}`}
            style={{ flex: 1 }}
            onClick={() => setMode("custom")}
          >
            Choisir mon matériel
          </button>
          <button
            type="button"
            className={`bo-btn ${mode === "none" ? "bo-btn-primary" : "bo-btn-secondary"}`}
            style={{ flex: 1 }}
            onClick={() => {
              setMode("none");
              setQuantities({});
            }}
          >
            Je n&apos;ai rien besoin
          </button>
        </div>

        {mode === "custom" && (
          <div className="bo-stack" style={{ marginTop: 8 }}>
            {data.catalog.map((item) => {
              const qty = quantities[item.code] || 0;
              return (
                <div
                  key={item.id}
                  className="bo-row"
                  style={{
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 0",
                    borderBottom: "1px solid var(--bo-border)",
                  }}
                >
                  <div style={{ paddingRight: 10 }}>
                    <div style={{ fontWeight: 600, color: "var(--bo-navy)" }}>
                      {item.city_ref ? `${item.city_ref} · ` : ""}
                      {item.label}
                    </div>
                    {item.dimensions && (
                      <div className="bo-muted" style={{ fontSize: "0.85rem" }}>
                        {item.dimensions}
                      </div>
                    )}
                  </div>

                  <div className="bo-row" style={{ alignItems: "center", gap: 8, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="bo-btn bo-btn-secondary"
                      aria-label={`Retirer 1 ${item.label}`}
                      style={{ minWidth: 44, minHeight: 44, padding: 0 }}
                      onClick={() => setQty(item.code, -1)}
                    >
                      −
                    </button>
                    <span
                      style={{
                        minWidth: 28,
                        textAlign: "center",
                        fontWeight: 700,
                        fontSize: "1.05rem",
                      }}
                    >
                      {qty}
                    </span>
                    <button
                      type="button"
                      className="bo-btn bo-btn-secondary"
                      aria-label={`Ajouter 1 ${item.label}`}
                      style={{ minWidth: 44, minHeight: 44, padding: 0 }}
                      onClick={() => setQty(item.code, 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Électricité & commentaire */}
      <div className="bo-card bo-stack">
        <label
          className="bo-row"
          style={{ alignItems: "flex-start", gap: 10, cursor: "pointer" }}
        >
          <input
            type="checkbox"
            checked={needsElectricity}
            onChange={(e) => setNeedsElectricity(e.target.checked)}
            style={{ width: 20, height: 20, marginTop: 2 }}
          />
          <span>
            <strong>J&apos;aurai besoin d&apos;électricité dans mon hall</strong>
            <br />
            <span className="bo-muted" style={{ fontSize: "0.88rem" }}>
              La Ville ne livre pas de rallonges : cela nous sert à préparer votre fiche d&apos;installation J-30.
            </span>
          </span>
        </label>

        <div>
          <label className="bo-label" htmlFor="bo-eq-comment">
            Précision pour l&apos;équipe (facultatif)
          </label>
          <textarea
            id="bo-eq-comment"
            className="bo-input"
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Ex. grilles à placer en fond de hall…"
          />
        </div>

        {error && <div className="bo-banner bo-banner-error">{error}</div>}
        {feedback && <div className="bo-banner bo-banner-ok">{feedback}</div>}

        <button type="submit" className="bo-btn bo-btn-primary" disabled={saving}>
          {saving ? "Enregistrement…" : "Valider ma demande matériel"}
        </button>
      </div>
    </form>
  );
};
