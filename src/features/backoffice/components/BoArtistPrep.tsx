// V4-Preparer (L5.2) — Checklist J-30 de préparation d'installation + Récap pratique J-7.

import React, { useCallback, useEffect, useState } from "react";
import {
  fetchArtistPrep,
  toggleArtistPrepItem,
  type BoArtistPrepResponse,
} from "../client/boClient";

interface BoArtistPrepProps {
  profileId?: string;
  onBack?: () => void;
}

export const BoArtistPrep: React.FC<BoArtistPrepProps> = ({ profileId, onBack }) => {
  const [data, setData] = useState<BoArtistPrepResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchArtistPrep(profileId);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger votre fiche de préparation.");
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggle = async (itemId: string, nextChecked: boolean) => {
    setBusyId(itemId);
    setError(null);
    try {
      await toggleArtistPrepItem(itemId, nextChecked);
      setData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((it) =>
                it.id === itemId ? { ...it, checked: nextChecked } : it
              ),
            }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mise à jour impossible.");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="bo-card">
        <p className="bo-muted" style={{ margin: 0 }}>Chargement de votre préparation…</p>
      </div>
    );
  }

  if (!data?.applicationId) {
    return (
      <div className="bo-card">
        <h2 className="bo-h2">Préparer mon installation</h2>
        <p className="bo-muted">Votre fiche de préparation apparaîtra une fois votre lieu attribué.</p>
      </div>
    );
  }

  const doneCount = data.items.filter((i) => i.checked).length;
  const totalCount = data.items.length;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  return (
    <div className="bo-stack">
      <div className="bo-card bo-stack">
        <div className="bo-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <h2 className="bo-h2" style={{ margin: 0 }}>Préparer mon installation</h2>
          {onBack && (
            <button type="button" className="bo-btn bo-btn-ghost" onClick={onBack}>
              Retour
            </button>
          )}
        </div>
        {data.venue && (
          <p className="bo-muted" style={{ margin: 0 }}>
            <strong>{data.venue.name}</strong>
            {data.venue.zoneName ? ` · ${data.venue.zoneName}` : ""}
          </p>
        )}

        {totalCount > 0 && (
          <div className="bo-row" style={{ gap: 10 }}>
            <div style={{ flex: 1, height: 8, borderRadius: 4, background: "#efe9da", overflow: "hidden" }}>
              <div style={{ width: `${pct}%`, height: 8, background: "#1e6b34", transition: "width 150ms" }} />
            </div>
            <strong style={{ fontSize: 13 }}>{doneCount} / {totalCount}</strong>
          </div>
        )}
      </div>

      {error && <div className="bo-banner bo-banner-error">{error}</div>}

      {/* Checklist J-30 */}
      <div className="bo-card bo-stack">
        <h3 className="bo-h3" style={{ margin: 0 }}>Points à prévoir pour ce hall</h3>
        {data.items.length === 0 ? (
          <p className="bo-muted" style={{ margin: 0 }}>
            Aucun point particulier à préparer pour l&apos;instant.
          </p>
        ) : (
          <div className="bo-stack" style={{ gap: 8 }}>
            {data.items.map((item) => (
              <label
                key={item.id}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 12,
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid var(--bo-border)",
                  background: item.checked ? "#f2faf4" : "#ffffff",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={item.checked}
                  disabled={busyId === item.id}
                  onChange={(e) => handleToggle(item.id, e.target.checked)}
                  style={{ width: 22, height: 22, marginTop: 2, flexShrink: 0 }}
                />
                <span>
                  <strong
                    style={{
                      display: "block",
                      textDecoration: item.checked ? "line-through" : "none",
                      color: item.checked ? "#1e5a30" : "var(--bo-navy)",
                    }}
                  >
                    {item.label}
                  </strong>
                  {item.details && (
                    <span className="bo-muted" style={{ fontSize: 13 }}>
                      {item.details}
                    </span>
                  )}
                </span>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Récap pratique J-7 */}
      <div className="bo-card bo-stack">
        <h3 className="bo-h3" style={{ margin: 0 }}>Récapitulatif pratique</h3>
        <div className="bo-list">
          <div className="bo-li">
            <span className="bo-muted" style={{ width: 92, flexShrink: 0 }}>Dates</span>
            <strong>19 et 20 septembre {data.edition.year}</strong>
          </div>
          <div className="bo-li">
            <span className="bo-muted" style={{ width: 92, flexShrink: 0 }}>Lieu</span>
            <strong>{data.venue ? `${data.venue.name}${data.venue.address ? ` — ${data.venue.address}` : ""}` : "À confirmer"}</strong>
          </div>
          {data.neighbors.length > 0 && (
            <div className="bo-li">
              <span className="bo-muted" style={{ width: 92, flexShrink: 0 }}>Voisins</span>
              <strong>{data.neighbors.join(", ")}</strong>
            </div>
          )}
          <div className="bo-li">
            <span className="bo-muted" style={{ width: 92, flexShrink: 0 }}>Matériel</span>
            <strong>{data.equipmentSummary.length > 0 ? data.equipmentSummary.join(", ") : "Aucun mobilier"}</strong>
          </div>
          <div className="bo-li">
            <span className="bo-muted" style={{ width: 92, flexShrink: 0 }}>Référent·e</span>
            <strong>
              {data.referent
                ? `${data.referent.fullName}${data.referent.phone ? ` (${data.referent.phone})` : ""}`
                : "À confirmer"}
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
};
