// Phase 4 Orga — Matériel complet :
// 1. Tableau par point de livraison (Point 1 / Point 2) + besoins collectifs (ex. 34 bancs Concerts)
// 2. Arbitrage des dépassements de stock Ville (V4-Orga-Materiel) + figeage
// 3. Bon de commande PDF officiel Ville de Nantes (V4-Orga-Commande)
// 4. Catalogue livrable modifiable
// 5. Retours lundi (V4-Orga-Retours)

import React, { useCallback, useEffect, useState } from "react";
import {
  deleteOrgaVenueAllocation,
  downloadOrgaOrderPdf,
  fetchOrgaEquipmentOverview,
  fetchOrgaReturnsOverview,
  freezeOrgaEquipmentOrder,
  resolveOrgaReturnDiscrepancy,
  saveOrgaEquipmentCatalogItem,
  saveOrgaEquipmentGrant,
  saveOrgaOrderMeta,
  saveOrgaVenueAllocation,
  sendOrgaOrderToCity,
  sendOrgaReturnsReport,
  updateOrgaVenueDeliveryPoint,
  type BoOrderFormMeta,
  type BoOrgaEquipmentOverview,
  type BoOrgaReturnsOverview,
} from "../client/boClient";

type SubTab = "matrix" | "arbitration" | "order" | "catalog" | "returns";

const EMPTY_META: BoOrderFormMeta = {
  organizationName: "Collectif Île Feydeau",
  responsibleName: "",
  responsiblePhone: "",
  responsibleEmail: "",
  delegateName: "",
  delegatePhone: "",
  delegateEmail: "",
  prefectureNumber: "",
  billingAddress: "",
  insuranceNumber: "",
  eventName: "1 Hall 1 Artiste",
  eventLocation: "Île Feydeau, Nantes",
  eventHoursStart: "10h00",
  eventHoursEnd: "19h00",
  recipientEmail: "DAEELE-Pret-Materiel@nantesmetropole.fr",
  comments: "",
  deliveryPoints: {
    "Point 1": {
      label: "Point 1 — Secteur Duguay-Trouin / Kervégan",
      storageAddress: "16 allée Duguay Trouin, 44000 Nantes",
    },
    "Point 2": {
      label: "Point 2 — Secteur Quai Turenne / Cour ovale",
      storageAddress: "8 quai Turenne, 44000 Nantes",
    },
  },
};

export const BoOrgaEquipment: React.FC = () => {
  const [subTab, setSubTab] = useState<SubTab>("matrix");
  const [data, setData] = useState<BoOrgaEquipmentOverview | null>(null);
  const [returnsData, setReturnsData] = useState<BoOrgaReturnsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Formulaire besoin collectif (ex. Concert = 34 bancs)
  const [showAllocForm, setShowAllocForm] = useState(false);
  const [allocVenueId, setAllocVenueId] = useState("");
  const [allocLabel, setAllocLabel] = useState("Concert");
  const [allocItems, setAllocItems] = useState<Record<string, number>>({});
  const [allocNotes, setAllocNotes] = useState("");

  // Formulaire en-tête Ville de Nantes
  const [meta, setMeta] = useState<BoOrderFormMeta>(EMPTY_META);

  // Formulaire ajout article catalogue
  const [newItemRef, setNewItemRef] = useState("");
  const [newItemLabel, setNewItemLabel] = useState("");
  const [newItemDims, setNewItemDims] = useState("");
  const [newItemStock, setNewItemStock] = useState(10);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const ov = await fetchOrgaEquipmentOverview();
      setData(ov);
      if (ov.venues.length > 0 && !allocVenueId) {
        setAllocVenueId(ov.venues[0].id);
      }
      const rawMeta = ov.edition.order_form_meta || {};
      setMeta({
        ...EMPTY_META,
        ...rawMeta,
        deliveryPoints: {
          ...EMPTY_META.deliveryPoints,
          ...(rawMeta.deliveryPoints || {}),
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger le matériel.");
    } finally {
      setLoading(false);
    }
  }, [allocVenueId]);

  const loadReturns = useCallback(async () => {
    try {
      const r = await fetchOrgaReturnsOverview();
      setReturnsData(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger les retours.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (subTab === "returns") void loadReturns();
  }, [subTab, loadReturns]);

  const handleSaveAlloc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocVenueId || !allocLabel.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await saveOrgaVenueAllocation({
        venueId: allocVenueId,
        label: allocLabel.trim(),
        items: allocItems,
        notes: allocNotes,
      });
      setShowAllocForm(false);
      setAllocItems({});
      setAllocNotes("");
      setNotice("Besoin collectif enregistré.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'enregistrement.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAlloc = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      await deleteOrgaVenueAllocation(id);
      setNotice("Besoin collectif supprimé.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Suppression impossible.");
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchDeliveryPoint = async (venueId: string, point: string) => {
    setBusy(true);
    setError(null);
    try {
      await updateOrgaVenueDeliveryPoint(venueId, point);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mise à jour du point impossible.");
    } finally {
      setBusy(false);
    }
  };

  const handleGrantChange = async (
    requestId: string,
    currentGranted: Record<string, number>,
    code: string,
    nextVal: number
  ) => {
    setBusy(true);
    setError(null);
    try {
      await saveOrgaEquipmentGrant(requestId, {
        ...currentGranted,
        [code]: Math.max(0, nextVal),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Arbitrage impossible.");
    } finally {
      setBusy(false);
    }
  };

  const handleFreeze = async () => {
    setBusy(true);
    setError(null);
    try {
      await freezeOrgaEquipmentOrder();
      setNotice("Commande figée et artistes notifiés de leur matériel accordé.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de figer la commande.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await saveOrgaOrderMeta(meta);
      setNotice("Informations du formulaire Ville de Nantes enregistrées.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPdf = async (point: string) => {
    setBusy(true);
    setError(null);
    try {
      await downloadOrgaOrderPdf(point);
      setNotice("PDF téléchargé.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Génération PDF impossible.");
    } finally {
      setBusy(false);
    }
  };

  const handleSendOrder = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await sendOrgaOrderToCity(meta.recipientEmail);
      setNotice(
        res.simulated
          ? `Envoi simulé en local (${res.filename}). Configurez RESEND_API_KEY pour l'envoi réel.`
          : `Bon de commande ${res.filename} envoyé à ${meta.recipientEmail}.`
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Envoi à la Ville impossible.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddCatalogItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemLabel.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await saveOrgaEquipmentCatalogItem({
        city_ref: newItemRef.trim(),
        label: newItemLabel.trim(),
        dimensions: newItemDims.trim(),
        city_stock: newItemStock,
      });
      setNewItemRef("");
      setNewItemLabel("");
      setNewItemDims("");
      setNewItemStock(10);
      setNotice("Article ajouté au catalogue.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ajout impossible.");
    } finally {
      setBusy(false);
    }
  };

  const handleResolveDiscrepancy = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      await resolveOrgaReturnDiscrepancy(id);
      setNotice("Écart marqué comme réglé.");
      await loadReturns();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de résoudre l'écart.");
    } finally {
      setBusy(false);
    }
  };

  const handleSendReturnsReport = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await sendOrgaReturnsReport({ recipientEmail: meta.recipientEmail });
      setNotice(
        res.simulated
          ? "Bilan de restitution simulé en local."
          : `Bilan de restitution envoyé à ${meta.recipientEmail}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Envoi du bilan impossible.");
    } finally {
      setBusy(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="bo-card">
        <p className="bo-muted" style={{ margin: 0 }}>Chargement du suivi matériel…</p>
      </div>
    );
  }

  const overCount = data.arbitration.overStock.length;

  return (
    <div className="bo-stack">
      {/* Sous-navigation Matériel */}
      <div className="bo-row" style={{ flexWrap: "wrap", gap: 6 }}>
        <button
          type="button"
          className={`bo-btn ${subTab === "matrix" ? "bo-btn-primary" : "bo-btn-secondary"}`}
          onClick={() => setSubTab("matrix")}
        >
          Tableau par lieu
        </button>
        <button
          type="button"
          className={`bo-btn ${subTab === "arbitration" ? "bo-btn-primary" : "bo-btn-secondary"}`}
          onClick={() => setSubTab("arbitration")}
        >
          Arbitrage{overCount > 0 ? ` (${overCount})` : ""}
        </button>
        <button
          type="button"
          className={`bo-btn ${subTab === "order" ? "bo-btn-primary" : "bo-btn-secondary"}`}
          onClick={() => setSubTab("order")}
        >
          Bon de commande PDF
        </button>
        <button
          type="button"
          className={`bo-btn ${subTab === "catalog" ? "bo-btn-primary" : "bo-btn-secondary"}`}
          onClick={() => setSubTab("catalog")}
        >
          Catalogue ({data.catalog.length})
        </button>
        <button
          type="button"
          className={`bo-btn ${subTab === "returns" ? "bo-btn-primary" : "bo-btn-secondary"}`}
          onClick={() => setSubTab("returns")}
        >
          Retours lundi
        </button>
      </div>

      {error && <div className="bo-banner bo-banner-error">{error}</div>}
      {notice && <div className="bo-banner bo-banner-ok">{notice}</div>}

      {/* =================================================================== */}
      {/* 1. TABLEAU PAR POINT DE LIVRAISON (style tableur historique)        */}
      {/* =================================================================== */}
      {subTab === "matrix" && (
        <div className="bo-stack">
          <div className="bo-card bo-row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <div>
              <h2 className="bo-h2" style={{ margin: 0 }}>Répartition par point de livraison</h2>
              <p className="bo-muted" style={{ margin: "4px 0 0" }}>
                2 points de livraison Mairie · inclut les demandes artistes et les besoins collectifs (ex. bancs concerts).
              </p>
            </div>
            <button
              type="button"
              className="bo-btn bo-btn-secondary"
              onClick={() => setShowAllocForm((v) => !v)}
            >
              {showAllocForm ? "Fermer" : "+ Besoin du lieu / collectif"}
            </button>
          </div>

          {showAllocForm && (
            <form onSubmit={handleSaveAlloc} className="bo-card bo-stack">
              <h3 className="bo-h3" style={{ margin: 0 }}>Ajouter ou modifier un besoin collectif (hors artiste)</h3>
              <div className="bo-row" style={{ flexWrap: "wrap", gap: 10 }}>
                <div style={{ flex: 1, minWidth: 180 }}>
                  <label className="bo-label" htmlFor="bo-alloc-venue">Lieu</label>
                  <select
                    id="bo-alloc-venue"
                    className="bo-input"
                    value={allocVenueId}
                    onChange={(e) => setAllocVenueId(e.target.value)}
                  >
                    {data.venues.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                </div>
                <div style={{ flex: 1, minWidth: 160 }}>
                  <label className="bo-label" htmlFor="bo-alloc-label">Libellé</label>
                  <input
                    id="bo-alloc-label"
                    className="bo-input"
                    value={allocLabel}
                    onChange={(e) => setAllocLabel(e.target.value)}
                    placeholder="Ex. Concert, Étudiants, Accueil"
                    required
                  />
                </div>
              </div>
              <div className="bo-row" style={{ flexWrap: "wrap", gap: 10 }}>
                {data.catalog.map((c) => (
                  <div key={c.code} style={{ minWidth: 110 }}>
                    <label className="bo-label" htmlFor={`bo-alloc-${c.code}`}>
                      {c.city_ref ? `${c.city_ref} ` : ""}{c.label}
                    </label>
                    <input
                      id={`bo-alloc-${c.code}`}
                      type="number"
                      min={0}
                      max={200}
                      className="bo-input"
                      value={allocItems[c.code] || 0}
                      onChange={(e) =>
                        setAllocItems((prev) => ({ ...prev, [c.code]: Number(e.target.value) || 0 }))
                      }
                    />
                  </div>
                ))}
              </div>
              <div>
                <label className="bo-label" htmlFor="bo-alloc-notes">Note (facultatif)</label>
                <input
                  id="bo-alloc-notes"
                  className="bo-input"
                  value={allocNotes}
                  onChange={(e) => setAllocNotes(e.target.value)}
                  placeholder="Ex. Bancs pour les concerts du week-end"
                />
              </div>
              <button type="submit" className="bo-btn bo-btn-primary" disabled={busy}>
                Enregistrer ce besoin collectif
              </button>
            </form>
          )}

          {data.matrix.deliveryPoints.map((pt) => {
            const isPoint1 = pt.deliveryPoint.includes("1");
            const accentBg = isPoint1 ? "#fde8e8" : "#e3f2e6";
            const accentText = isPoint1 ? "#8b2222" : "#1f5a2c";
            return (
              <div key={pt.deliveryPoint} className="bo-card" style={{ overflowX: "auto" }}>
                <div
                  style={{
                    background: accentBg,
                    color: accentText,
                    padding: "8px 12px",
                    borderRadius: 8,
                    fontWeight: 700,
                    marginBottom: 10,
                  }}
                >
                  {meta.deliveryPoints[pt.deliveryPoint]?.label || pt.deliveryPoint}
                </div>

                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid var(--bo-navy)", textAlign: "left" }}>
                      <th style={{ padding: "6px 8px" }}>Lieu / Artiste</th>
                      <th style={{ padding: "6px 6px" }}>Point</th>
                      {data.catalog.map((c) => (
                        <th key={c.code} style={{ padding: "6px 6px", textAlign: "center" }} title={c.label}>
                          {c.city_ref || c.code}
                          <div style={{ fontWeight: 400, fontSize: "0.72rem", color: "var(--bo-muted)" }}>
                            {c.label.split(" ")[0]}
                          </div>
                        </th>
                      ))}
                      <th style={{ padding: "6px 8px" }}>Référent</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pt.venues.map((v) => (
                      <React.Fragment key={v.venueId}>
                        <tr style={{ background: "#f4f6fa", fontWeight: 700, borderTop: "1px solid var(--bo-border)" }}>
                          <td style={{ padding: "7px 8px" }}>{v.venueName}</td>
                          <td style={{ padding: "4px 6px" }}>
                            {v.venueId !== "unplaced" && (
                              <select
                                aria-label={`Point de livraison pour ${v.venueName}`}
                                value={v.deliveryPoint}
                                disabled={busy}
                                onChange={(e) => handleSwitchDeliveryPoint(v.venueId, e.target.value)}
                                style={{ fontSize: "0.78rem", padding: "3px 6px", borderRadius: 6 }}
                              >
                                <option value="Point 1">Point 1</option>
                                <option value="Point 2">Point 2</option>
                              </select>
                            )}
                          </td>
                          {data.catalog.map((c) => (
                            <td key={c.code} style={{ padding: "7px 6px", textAlign: "center" }}>
                              {v.subtotals[c.code] || ""}
                            </td>
                          ))}
                          <td style={{ padding: "7px 8px", fontWeight: 400, fontSize: "0.82rem" }}>
                            {v.referentName || v.referentEmail || "—"}
                          </td>
                        </tr>
                        {v.rows.map((row) => (
                          <tr key={`${row.kind}-${row.id}`} style={{ borderTop: "1px dashed #e5e8ef" }}>
                            <td style={{ padding: "5px 8px 5px 18px" }} colSpan={2}>
                              {row.kind === "collective" ? (
                                <span style={{ color: "var(--bo-blue)", fontWeight: 600 }}>
                                  [Orga] {row.label}
                                </span>
                              ) : (
                                row.label
                              )}
                              {row.kind === "collective" && (
                                <button
                                  type="button"
                                  className="bo-btn bo-btn-ghost"
                                  style={{ marginLeft: 8, padding: "2px 6px", minHeight: 26, fontSize: "0.75rem" }}
                                  onClick={() => handleDeleteAlloc(row.id)}
                                >
                                  Supprimer
                                </button>
                              )}
                            </td>
                            {data.catalog.map((c) => (
                              <td key={c.code} style={{ padding: "5px 6px", textAlign: "center", color: "var(--bo-muted)" }}>
                                {row.items[c.code] || ""}
                              </td>
                            ))}
                            <td />
                          </tr>
                        ))}
                      </React.Fragment>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: "var(--bo-navy)", color: "#fff", fontWeight: 700 }}>
                      <td style={{ padding: "8px" }} colSpan={2}>Total {pt.deliveryPoint}</td>
                      {data.catalog.map((c) => (
                        <td key={c.code} style={{ padding: "8px 6px", textAlign: "center" }}>
                          {pt.totals[c.code] || 0}
                        </td>
                      ))}
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            );
          })}
        </div>
      )}

      {/* =================================================================== */}
      {/* 2. ARBITRAGE (V4-Orga-Materiel)                                     */}
      {/* =================================================================== */}
      {subTab === "arbitration" && (
        <div className="bo-stack">
          <div className="bo-card bo-stack">
            <div className="bo-row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <h2 className="bo-h2" style={{ margin: 0 }}>Arbitrage & stock Ville</h2>
              <button
                type="button"
                className="bo-btn bo-btn-primary"
                disabled={busy || data.arbitration.hasAnyOverGrant}
                onClick={handleFreeze}
              >
                {data.order?.status === "frozen" || data.order?.status === "sent"
                  ? "Mettre à jour & re-figer"
                  : "Figer la commande"}
              </button>
            </div>

            {data.arbitration.overStock.length === 0 ? (
              <div className="bo-banner bo-banner-ok">
                Tout passe dans le stock de la Ville : aucun dépassement à arbitrer.
              </div>
            ) : (
              <div className="bo-stack">
                {data.arbitration.overStock.map((line) => (
                  <div key={line.code} className="bo-banner bo-banner-warn">
                    <strong>
                      {line.cityRef ? `${line.cityRef} · ` : ""}
                      {line.label}
                    </strong>{" "}
                    : {line.grantedTotal} attribué(s) pour {line.cityStock} disponible(s) (demandé : {line.requestedTotal}).
                  </div>
                ))}
              </div>
            )}

            <div className="bo-row" style={{ flexWrap: "wrap", gap: 8 }}>
              {data.arbitration.lines.map((l) => (
                <span
                  key={l.code}
                  className="bo-badge"
                  style={{
                    background: l.grantedTotal > l.cityStock ? "#fde8e8" : "#eef2f9",
                    color: l.grantedTotal > l.cityStock ? "#9b1c1c" : "var(--bo-navy)",
                  }}
                >
                  {l.cityRef ? `${l.cityRef} ` : ""}
                  {l.label} : {l.grantedTotal} / {l.cityStock}
                </span>
              ))}
            </div>
          </div>

          {data.requests.map((r) => {
            const effective = r.granted_items ?? r.requested_items ?? {};
            return (
              <div key={r.id} className="bo-card bo-stack">
                <div className="bo-row" style={{ justifyContent: "space-between" }}>
                  <strong>{r.artistName}</strong>
                  <span className="bo-muted">{r.venueName}</span>
                </div>
                {r.mode === "none" ? (
                  <p className="bo-muted" style={{ margin: 0 }}>Aucun matériel demandé.</p>
                ) : (
                  <div className="bo-row" style={{ flexWrap: "wrap", gap: 10 }}>
                    {data.catalog.map((c) => {
                      const reqQty = r.requested_items[c.code] || 0;
                      const grantQty = effective[c.code] || 0;
                      if (reqQty === 0 && grantQty === 0) return null;
                      return (
                        <div key={c.code} style={{ minWidth: 130 }}>
                          <div style={{ fontSize: "0.82rem", fontWeight: 600 }}>
                            {c.label} (dem. {reqQty})
                          </div>
                          <div className="bo-row" style={{ gap: 6, alignItems: "center", marginTop: 4 }}>
                            <button
                              type="button"
                              className="bo-btn bo-btn-secondary"
                              style={{ minWidth: 36, minHeight: 36, padding: 0 }}
                              disabled={busy}
                              onClick={() => handleGrantChange(r.id, effective, c.code, grantQty - 1)}
                            >
                              −
                            </button>
                            <strong style={{ minWidth: 22, textAlign: "center" }}>{grantQty}</strong>
                            <button
                              type="button"
                              className="bo-btn bo-btn-secondary"
                              style={{ minWidth: 36, minHeight: 36, padding: 0 }}
                              disabled={busy}
                              onClick={() => handleGrantChange(r.id, effective, c.code, grantQty + 1)}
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
            );
          })}
        </div>
      )}

      {/* =================================================================== */}
      {/* 3. BON DE COMMANDE PDF VILLE DE NANTES (V4-Orga-Commande)           */}
      {/* =================================================================== */}
      {subTab === "order" && (
        <div className="bo-stack">
          <div className="bo-card bo-stack">
            <h2 className="bo-h2" style={{ margin: 0 }}>Bon de commande Ville de Nantes (PDF)</h2>
            <p className="bo-muted" style={{ margin: 0 }}>
              Génère automatiquement 1 page formulaire officiel par point de livraison (Point 1 & Point 2) + l&apos;annexe par lieu et référent.
              Pensez à joindre votre attestation d&apos;assurance RC (envoi recommandé ≥ 3 mois avant).
            </p>
            {data.order?.sent_at && (
              <div className="bo-banner bo-banner-ok">
                Dernier envoi enregistré le {new Date(data.order.sent_at).toLocaleDateString("fr-FR")} à {data.order.recipient_email}.
              </div>
            )}

            <div className="bo-row" style={{ flexWrap: "wrap", gap: 8 }}>
              <button
                type="button"
                className="bo-btn bo-btn-primary"
                disabled={busy}
                onClick={() => handleDownloadPdf("all")}
              >
                Télécharger le PDF complet (2 points + annexe)
              </button>
              <button
                type="button"
                className="bo-btn bo-btn-secondary"
                disabled={busy}
                onClick={() => handleDownloadPdf("Point 1")}
              >
                PDF Point 1 seul
              </button>
              <button
                type="button"
                className="bo-btn bo-btn-secondary"
                disabled={busy}
                onClick={() => handleDownloadPdf("Point 2")}
              >
                PDF Point 2 seul
              </button>
            </div>
          </div>

          <form onSubmit={handleSaveMeta} className="bo-card bo-stack">
            <h3 className="bo-h3" style={{ margin: 0 }}>En-tête officiel (sauvegardé pour les prochaines éditions)</h3>
            <div className="bo-row" style={{ flexWrap: "wrap", gap: 10 }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <label className="bo-label">Structure organisatrice</label>
                <input
                  className="bo-input"
                  value={meta.organizationName}
                  onChange={(e) => setMeta({ ...meta, organizationName: e.target.value })}
                />
              </div>
              <div style={{ flex: 1, minWidth: 200 }}>
                <label className="bo-label">Destinataire Ville de Nantes</label>
                <input
                  className="bo-input"
                  value={meta.recipientEmail}
                  onChange={(e) => setMeta({ ...meta, recipientEmail: e.target.value })}
                />
              </div>
            </div>

            <div className="bo-row" style={{ flexWrap: "wrap", gap: 10 }}>
              <div style={{ flex: 1, minWidth: 160 }}>
                <label className="bo-label">Responsable</label>
                <input
                  className="bo-input"
                  value={meta.responsibleName}
                  onChange={(e) => setMeta({ ...meta, responsibleName: e.target.value })}
                />
              </div>
              <div style={{ flex: 1, minWidth: 140 }}>
                <label className="bo-label">Tél. responsable</label>
                <input
                  className="bo-input"
                  value={meta.responsiblePhone}
                  onChange={(e) => setMeta({ ...meta, responsiblePhone: e.target.value })}
                />
              </div>
              <div style={{ flex: 1, minWidth: 180 }}>
                <label className="bo-label">Courriel responsable</label>
                <input
                  className="bo-input"
                  value={meta.responsibleEmail}
                  onChange={(e) => setMeta({ ...meta, responsibleEmail: e.target.value })}
                />
              </div>
            </div>

            <div className="bo-row" style={{ flexWrap: "wrap", gap: 10 }}>
              <div style={{ flex: 1, minWidth: 160 }}>
                <label className="bo-label">Personne déléguée</label>
                <input
                  className="bo-input"
                  value={meta.delegateName}
                  onChange={(e) => setMeta({ ...meta, delegateName: e.target.value })}
                />
              </div>
              <div style={{ flex: 1, minWidth: 140 }}>
                <label className="bo-label">Tél. délégué</label>
                <input
                  className="bo-input"
                  value={meta.delegatePhone}
                  onChange={(e) => setMeta({ ...meta, delegatePhone: e.target.value })}
                />
              </div>
              <div style={{ flex: 1, minWidth: 180 }}>
                <label className="bo-label">Courriel délégué</label>
                <input
                  className="bo-input"
                  value={meta.delegateEmail}
                  onChange={(e) => setMeta({ ...meta, delegateEmail: e.target.value })}
                />
              </div>
            </div>

            <div className="bo-row" style={{ flexWrap: "wrap", gap: 10 }}>
              <div style={{ flex: 1, minWidth: 160 }}>
                <label className="bo-label">N° Préfecture</label>
                <input
                  className="bo-input"
                  value={meta.prefectureNumber}
                  onChange={(e) => setMeta({ ...meta, prefectureNumber: e.target.value })}
                />
              </div>
              <div style={{ flex: 1, minWidth: 180 }}>
                <label className="bo-label">N° attestation assurance RC</label>
                <input
                  className="bo-input"
                  value={meta.insuranceNumber}
                  onChange={(e) => setMeta({ ...meta, insuranceNumber: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="bo-label">Adresse de facturation (si perte ou casse)</label>
              <input
                className="bo-input"
                value={meta.billingAddress}
                onChange={(e) => setMeta({ ...meta, billingAddress: e.target.value })}
              />
            </div>

            <div className="bo-row" style={{ flexWrap: "wrap", gap: 10 }}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <label className="bo-label">Adresse livraison / stockage — Point 1</label>
                <input
                  className="bo-input"
                  value={meta.deliveryPoints["Point 1"]?.storageAddress || ""}
                  onChange={(e) =>
                    setMeta({
                      ...meta,
                      deliveryPoints: {
                        ...meta.deliveryPoints,
                        "Point 1": {
                          label: meta.deliveryPoints["Point 1"]?.label || "Point 1",
                          storageAddress: e.target.value,
                        },
                      },
                    })
                  }
                />
              </div>
              <div style={{ flex: 1, minWidth: 220 }}>
                <label className="bo-label">Adresse livraison / stockage — Point 2</label>
                <input
                  className="bo-input"
                  value={meta.deliveryPoints["Point 2"]?.storageAddress || ""}
                  onChange={(e) =>
                    setMeta({
                      ...meta,
                      deliveryPoints: {
                        ...meta.deliveryPoints,
                        "Point 2": {
                          label: meta.deliveryPoints["Point 2"]?.label || "Point 2",
                          storageAddress: e.target.value,
                        },
                      },
                    })
                  }
                />
              </div>
            </div>

            <div className="bo-row" style={{ gap: 10, flexWrap: "wrap" }}>
              <button type="submit" className="bo-btn bo-btn-secondary" disabled={busy}>
                Enregistrer ces informations
              </button>
              <button
                type="button"
                className="bo-btn bo-btn-primary"
                disabled={busy}
                onClick={handleSendOrder}
              >
                Envoyer le PDF par e-mail à la Ville
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =================================================================== */}
      {/* 4. CATALOGUE LIVRABLE MODIFIABLE                                    */}
      {/* =================================================================== */}
      {subTab === "catalog" && (
        <div className="bo-stack">
          <div className="bo-card bo-stack">
            <h2 className="bo-h2" style={{ margin: 0 }}>Catalogue matériel livrable (Ville de Nantes)</h2>
            {data.catalog.map((item) => (
              <div
                key={item.id}
                className="bo-row"
                style={{
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "8px 0",
                  borderBottom: "1px solid var(--bo-border)",
                }}
              >
                <div>
                  <strong>
                    {item.city_ref ? `${item.city_ref} · ` : ""}
                    {item.label}
                  </strong>
                  {item.dimensions && <div className="bo-muted">{item.dimensions}</div>}
                </div>
                <span className="bo-badge">Stock Ville : {item.city_stock}</span>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddCatalogItem} className="bo-card bo-stack">
            <h3 className="bo-h3" style={{ margin: 0 }}>Ajouter un article livrable au catalogue</h3>
            <div className="bo-row" style={{ flexWrap: "wrap", gap: 10 }}>
              <div style={{ width: 90 }}>
                <label className="bo-label">N° Ville</label>
                <input
                  className="bo-input"
                  value={newItemRef}
                  onChange={(e) => setNewItemRef(e.target.value)}
                  placeholder="Ex. 19"
                />
              </div>
              <div style={{ flex: 1, minWidth: 160 }}>
                <label className="bo-label">Libellé</label>
                <input
                  className="bo-input"
                  value={newItemLabel}
                  onChange={(e) => setNewItemLabel(e.target.value)}
                  placeholder="Ex. Panneau d'affichage"
                  required
                />
              </div>
              <div style={{ flex: 1, minWidth: 150 }}>
                <label className="bo-label">Dimensions</label>
                <input
                  className="bo-input"
                  value={newItemDims}
                  onChange={(e) => setNewItemDims(e.target.value)}
                  placeholder="2 m × 1 m"
                />
              </div>
              <div style={{ width: 110 }}>
                <label className="bo-label">Stock Ville</label>
                <input
                  type="number"
                  min={0}
                  className="bo-input"
                  value={newItemStock}
                  onChange={(e) => setNewItemStock(Number(e.target.value) || 0)}
                />
              </div>
            </div>
            <button type="submit" className="bo-btn bo-btn-secondary" disabled={busy}>
              Ajouter au catalogue
            </button>
          </form>
        </div>
      )}

      {/* =================================================================== */}
      {/* 5. RETOURS LUNDI (V4-Orga-Retours)                                  */}
      {/* =================================================================== */}
      {subTab === "returns" && (
        <div className="bo-stack">
          <div className="bo-card bo-stack">
            <h2 className="bo-h2" style={{ margin: 0 }}>Retours lundi — Bilan de restitution</h2>
            {returnsData ? (
              <>
                <div className="bo-row" style={{ gap: 12, flexWrap: "wrap" }}>
                  <span className="bo-badge">
                    Pièces rendues : {returnsData.returnedPieces} / {returnsData.totalExpectedPieces}
                  </span>
                  <span className="bo-badge">
                    Écarts ouverts : {returnsData.openDiscrepanciesCount}
                  </span>
                </div>

                {returnsData.discrepancies.length === 0 ? (
                  <div className="bo-banner bo-banner-ok">
                    Aucun écart signalé par les référents.
                  </div>
                ) : (
                  <div className="bo-stack">
                    {returnsData.discrepancies.map((d) => (
                      <div key={d.id} className="bo-card" style={{ background: "#fff9f5" }}>
                        <div className="bo-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                          <strong>
                            {d.venueName} — {d.artistName}
                          </strong>
                          <span className="bo-badge">
                            {d.status === "resolved" ? "Réglé" : d.discrepancyType}
                          </span>
                        </div>
                        {d.discrepancyNote && <p style={{ margin: "6px 0" }}>{d.discrepancyNote}</p>}
                        {d.artistNote && (
                          <p className="bo-muted" style={{ margin: "4px 0" }}>
                            Note artiste : {d.artistNote}
                          </p>
                        )}
                        {d.photoUrl && (
                          <a href={d.photoUrl} target="_blank" rel="noreferrer" className="bo-link">
                            Voir la photo de l&apos;écart
                          </a>
                        )}
                        {d.status === "discrepancy" && (
                          <div style={{ marginTop: 8 }}>
                            <button
                              type="button"
                              className="bo-btn bo-btn-secondary"
                              disabled={busy}
                              onClick={() => handleResolveDiscrepancy(d.id)}
                            >
                              Marquer comme réglé
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  className="bo-btn bo-btn-primary"
                  disabled={busy}
                  onClick={handleSendReturnsReport}
                >
                  Envoyer le bilan de restitution à la Ville
                </button>
              </>
            ) : (
              <p className="bo-muted">Chargement des retours…</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
