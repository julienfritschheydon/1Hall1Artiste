// L5.1 — Vue Orga « Préparer l'installation J-30 » :
// Génération par règles (venue_facts + needs_electricity), relecture/édition par lieu,
// envoi J-30 et accès à la feuille de hall imprimable.

import React, { useCallback, useEffect, useState } from "react";
import {
  deleteOrgaPrepItem,
  fetchOrgaPrepOverview,
  generateOrgaPrepChecklists,
  saveOrgaPrepItem,
  type BoOrgaPrepOverview,
} from "../client/boClient";
import { BoHallSheet } from "./BoHallSheet";

export const BoOrgaPrep: React.FC = () => {
  const [data, setData] = useState<BoOrgaPrepOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [hallSheetVenueId, setHallSheetVenueId] = useState<string | null>(null);
  const [addingForAppId, setAddingForAppId] = useState<string | null>(null);
  const [newLabel, setNewLabel] = useState("");
  const [newDetails, setNewDetails] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const ov = await fetchOrgaPrepOverview();
      setData(ov);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger la préparation J-30.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleGenerate = async (venueId?: string, markReviewed = false) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await generateOrgaPrepChecklists({ venueId, markReviewed });
      setNotice(
        markReviewed
          ? `Fiches validées et envoyées J-30 (${res.reviewedCount} artiste(s), ${res.generatedCount} point(s) généré(s)).`
          : `${res.generatedCount} point(s) généré(s) depuis les contraintes des lieux.`
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Génération impossible.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddItem = async (e: React.FormEvent, applicationId: string) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await saveOrgaPrepItem({ applicationId, label: newLabel.trim(), details: newDetails.trim() });
      setAddingForAppId(null);
      setNewLabel("");
      setNewDetails("");
      setNotice("Point ajouté à la checklist.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ajout impossible.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteItem = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      await deleteOrgaPrepItem(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Suppression impossible.");
    } finally {
      setBusy(false);
    }
  };

  if (hallSheetVenueId) {
    return (
      <div style={{ padding: "16px 14px 96px" }}>
        <BoHallSheet venueId={hallSheetVenueId} onClose={() => setHallSheetVenueId(null)} />
      </div>
    );
  }

  return (
    <main style={{ padding: "16px 14px 96px" }} className="bo-stack">
      <div className="bo-card bo-stack">
        <h2 className="bo-h2" style={{ margin: 0 }}>Préparer l&apos;installation (J-30)</h2>
        <p className="bo-muted" style={{ margin: 0 }}>
          Génère automatiquement la checklist de chaque artiste à partir des contraintes de son hall (sans les points électriques s&apos;il n&apos;a pas demandé d&apos;électricité).
        </p>
        <div className="bo-row" style={{ flexWrap: "wrap", gap: 8 }}>
          <button
            type="button"
            className="bo-btn bo-btn-secondary"
            disabled={busy}
            onClick={() => handleGenerate(undefined, false)}
          >
            Générer les fiches
          </button>
          <button
            type="button"
            className="bo-btn bo-btn-primary"
            disabled={busy}
            onClick={() => handleGenerate(undefined, true)}
          >
            Valider et envoyer J-30 à tous
          </button>
        </div>
      </div>

      {error && <div className="bo-banner bo-banner-error">{error}</div>}
      {notice && <div className="bo-banner bo-banner-ok">{notice}</div>}

      {loading && (
        <div className="bo-card">
          <p className="bo-muted" style={{ margin: 0 }}>Chargement des lieux…</p>
        </div>
      )}

      {!loading &&
        data &&
        data.venues
          .filter((v) => v.artists.length > 0 || v.factsCount > 0)
          .map((v) => (
            <div key={v.id} className="bo-card bo-stack">
              <div className="bo-row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                <div>
                  <strong className="bo-h3">{v.name}</strong>
                  <div className="bo-muted" style={{ fontSize: 13 }}>
                    {v.factsCount} contrainte(s) · {v.artists.length} artiste(s) placé(s)
                  </div>
                </div>
                <div className="bo-row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="bo-btn bo-btn-secondary"
                    style={{ minHeight: 38, padding: "0 12px", fontSize: 14 }}
                    onClick={() => setHallSheetVenueId(v.id)}
                  >
                    Feuille de hall
                  </button>
                  {v.artists.length > 0 && (
                    <button
                      type="button"
                      className="bo-btn bo-btn-secondary"
                      style={{ minHeight: 38, padding: "0 12px", fontSize: 14 }}
                      disabled={busy}
                      onClick={() => handleGenerate(v.id, true)}
                    >
                      Envoyer ce lieu
                    </button>
                  )}
                </div>
              </div>

              {v.artists.map((a) => (
                <div
                  key={a.applicationId}
                  style={{ borderTop: "1px solid var(--bo-border)", paddingTop: 10 }}
                  className="bo-stack"
                >
                  <div className="bo-row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
                    <strong>{a.artistName}</strong>
                    <span className="bo-badge">
                      {a.totalCount === 0
                        ? "Non générée"
                        : `${a.checkedCount} / ${a.totalCount} cochés${a.reviewed ? " · Validée" : ""}`}
                    </span>
                  </div>

                  {a.items.length > 0 && (
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      {a.items.map((it) => (
                        <li key={it.id} style={{ fontSize: 14, marginBottom: 4 }}>
                          <span style={{ textDecoration: it.checked ? "line-through" : "none" }}>
                            {it.label}
                          </span>
                          <button
                            type="button"
                            className="bo-btn bo-btn-ghost"
                            style={{ marginLeft: 6, minHeight: 26, padding: "0 6px", fontSize: 12 }}
                            disabled={busy}
                            onClick={() => handleDeleteItem(it.id)}
                          >
                            Retirer
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  {addingForAppId === a.applicationId ? (
                    <form onSubmit={(e) => handleAddItem(e, a.applicationId)} className="bo-stack">
                      <input
                        className="bo-input"
                        value={newLabel}
                        onChange={(e) => setNewLabel(e.target.value)}
                        placeholder="Point à préparer…"
                        required
                      />
                      <input
                        className="bo-input"
                        value={newDetails}
                        onChange={(e) => setNewDetails(e.target.value)}
                        placeholder="Précision (facultatif)"
                      />
                      <div className="bo-row" style={{ gap: 8 }}>
                        <button type="submit" className="bo-btn bo-btn-primary" disabled={busy}>
                          Ajouter
                        </button>
                        <button
                          type="button"
                          className="bo-btn bo-btn-secondary"
                          onClick={() => setAddingForAppId(null)}
                        >
                          Annuler
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div>
                      <button
                        type="button"
                        className="bo-btn bo-btn-ghost"
                        style={{ minHeight: 34, padding: "0 8px", fontSize: 13 }}
                        onClick={() => setAddingForAppId(a.applicationId)}
                      >
                        + Ajouter un point pour {a.artistName}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
    </main>
  );
};
