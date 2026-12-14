// V4-Referent (L4.5) — Espace Référent (/referent) :
// 3 jours : Ven. 18 (Livraison Mairie), Sam. 19 (Remises aux artistes), Dim. 20 (Retours + écart/photo).

import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  confirmReferentHandover,
  fetchBoSession,
  fetchReferentOverview,
  type BoReferentOverview,
  type BoSessionResponse,
} from "../client/boClient";
import { BoHallSheet } from "../components/BoHallSheet";
import "../theme.css";

type DayTab = "delivery" | "pickup" | "return";

export const BoReferentShell: React.FC = () => {
  const [me, setMe] = useState<BoSessionResponse | null>(null);
  const [data, setData] = useState<BoReferentOverview | null>(null);
  const [day, setDay] = useState<DayTab>("delivery");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // État formulaire d'écart
  const [discKey, setDiscKey] = useState<string | null>(null);
  const [discType, setDiscType] = useState<"missing" | "damaged" | "other">("missing");
  const [discNote, setDiscNote] = useState("");
  const [discPhoto, setDiscPhoto] = useState<string>("");
  const [hallSheetVenueId, setHallSheetVenueId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const auth = await fetchBoSession();
      setMe(auth);
      if (auth.authenticated) {
        const ov = await fetchReferentOverview();
        setData(ov);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger l'espace référent.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleConfirm = async (
    venueId: string,
    phase: DayTab,
    itemsExpected: Record<string, number>,
    applicationId?: string | null
  ) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await confirmReferentHandover({
        venueId,
        applicationId: applicationId ?? null,
        phase,
        status: "confirmed",
        itemsExpected,
        itemsActual: itemsExpected,
      });
      setNotice("Validé !");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Validation impossible.");
    } finally {
      setBusy(false);
    }
  };

  const handleReportDiscrepancy = async (
    venueId: string,
    phase: DayTab,
    itemsExpected: Record<string, number>,
    applicationId?: string | null
  ) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await confirmReferentHandover({
        venueId,
        applicationId: applicationId ?? null,
        phase,
        status: "discrepancy",
        itemsExpected,
        itemsActual: itemsExpected,
        discrepancyType: discType,
        discrepancyNote: discNote,
        discrepancyPhotoDataUrl: discPhoto || undefined,
      });
      setDiscKey(null);
      setDiscNote("");
      setDiscPhoto("");
      setNotice("Écart signalé à l'équipe orga.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signalement impossible.");
    } finally {
      setBusy(false);
    }
  };

  const handlePhotoFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setDiscPhoto(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const formatItems = (items: Record<string, number>) => {
    const entries = Object.entries(items).filter(([, q]) => q > 0);
    if (entries.length === 0) return "Aucun matériel";
    return entries
      .map(([code, qty]) => {
        const cat = data?.catalog.find((c) => c.code === code);
        return `${qty} ${cat ? cat.label : code}`;
      })
      .join(", ");
  };

  return (
    <div className="bo-v4">
      <div className="bo-v4-shell" style={{ paddingBottom: 90 }}>
        <header className="bo-top">
          <div>
            <div style={{ fontSize: 12, color: "#c9d0e6" }}>Espace Référent · 1 Hall 1 Artiste</div>
            <span className="bo-h" style={{ fontSize: 18, fontWeight: 700, color: "#ffffff" }}>Suivi matériel du hall</span>
          </div>
          <Link to="/orga" className="bo-pill" style={{ background: "#33406a", color: "#ffffff", textDecoration: "none" }}>
            Espace Orga
          </Link>
        </header>

        <main style={{ padding: "16px 14px" }} className="bo-stack">
        {loading && (
          <div className="bo-card">
            <p className="bo-muted" style={{ margin: 0 }}>Chargement…</p>
          </div>
        )}

        {!loading && (!me || !me.authenticated) && (
          <div className="bo-card bo-stack">
            <p style={{ margin: 0 }}>Connectez-vous pour accéder à vos lieux de référent.</p>
            <Link to="/artiste" className="bo-btn bo-btn-primary">
              Se connecter
            </Link>
          </div>
        )}

        {error && <div className="bo-banner bo-banner-error">{error}</div>}
        {notice && <div className="bo-banner bo-banner-ok">{notice}</div>}

        {!loading && data && hallSheetVenueId && (
          <BoHallSheet venueId={hallSheetVenueId} onClose={() => setHallSheetVenueId(null)} />
        )}

        {!loading && data && !hallSheetVenueId && (
          <>
            <div className="bo-row" style={{ gap: 8 }}>
              <button
                type="button"
                className={`bo-btn ${day === "delivery" ? "bo-btn-primary" : "bo-btn-secondary"}`}
                style={{ flex: 1 }}
                onClick={() => setDay("delivery")}
              >
                Ven. 18 · Livraison
              </button>
              <button
                type="button"
                className={`bo-btn ${day === "pickup" ? "bo-btn-primary" : "bo-btn-secondary"}`}
                style={{ flex: 1 }}
                onClick={() => setDay("pickup")}
              >
                Sam. 19 · Remises
              </button>
              <button
                type="button"
                className={`bo-btn ${day === "return" ? "bo-btn-primary" : "bo-btn-secondary"}`}
                style={{ flex: 1 }}
                onClick={() => setDay("return")}
              >
                Dim. 20 · Retours
              </button>
            </div>

            {data.venues.length === 0 ? (
              <div className="bo-card">
                <p className="bo-muted" style={{ margin: 0 }}>Aucun lieu ne vous est assigné comme référent.</p>
              </div>
            ) : (
              data.venues.map((v) => (
                <div key={v.id} className="bo-card bo-stack">
                  <div className="bo-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <h2 className="bo-h2" style={{ margin: 0 }}>{v.name}</h2>
                      <div className="bo-muted" style={{ fontSize: "0.85rem" }}>{v.deliveryPoint}</div>
                    </div>
                    <button
                      type="button"
                      className="bo-btn bo-btn-secondary"
                      style={{ minHeight: 36, padding: "0 10px", fontSize: 13 }}
                      onClick={() => setHallSheetVenueId(v.id)}
                    >
                      Feuille de hall
                    </button>
                  </div>

                  {day === "delivery" && (
                    <div className="bo-stack">
                      <p style={{ margin: 0 }}>
                        <strong>Attendu Mairie :</strong> {formatItems(v.expectedTotals)}
                      </p>
                      <div className="bo-row" style={{ gap: 8, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="bo-btn bo-btn-primary"
                          disabled={busy}
                          onClick={() => handleConfirm(v.id, "delivery", v.expectedTotals, null)}
                        >
                          {v.delivery?.status === "confirmed" ? "Livraison reçue ✓" : "Tout reçu conforme"}
                        </button>
                        <button
                          type="button"
                          className="bo-btn bo-btn-secondary"
                          onClick={() => setDiscKey(`${v.id}:delivery`)}
                        >
                          Signaler un écart
                        </button>
                      </div>
                      {discKey === `${v.id}:delivery` && (
                        <div className="bo-card bo-stack" style={{ background: "#fff9f5" }}>
                          <select
                            className="bo-input"
                            value={discType}
                            onChange={(e) => setDiscType(e.target.value as "missing" | "damaged" | "other")}
                          >
                            <option value="missing">Manquant</option>
                            <option value="damaged">Abîmé</option>
                            <option value="other">Autre</option>
                          </select>
                          <input
                            className="bo-input"
                            value={discNote}
                            onChange={(e) => setDiscNote(e.target.value)}
                            placeholder="Précisez ce qui manque ou est abîmé…"
                          />
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handlePhotoFile(e.target.files?.[0])}
                          />
                          <button
                            type="button"
                            className="bo-btn bo-btn-primary"
                            disabled={busy}
                            onClick={() => handleReportDiscrepancy(v.id, "delivery", v.expectedTotals, null)}
                          >
                            Envoyer le signalement
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {(day === "pickup" || day === "return") && (
                    <div className="bo-stack">
                      {v.artists.length === 0 ? (
                        <p className="bo-muted" style={{ margin: 0 }}>Aucun artiste avec matériel dans ce lieu.</p>
                      ) : (
                        v.artists.map((a) => {
                          const record = day === "pickup" ? a.pickup : a.returnHandover;
                          const rowKey = `${v.id}:${a.applicationId}:${day}`;
                          return (
                            <div
                              key={a.applicationId}
                              style={{
                                paddingTop: 10,
                                borderTop: "1px solid var(--bo-border)",
                              }}
                              className="bo-stack"
                            >
                              <div className="bo-row" style={{ justifyContent: "space-between" }}>
                                <strong>{a.artistName}</strong>
                                <span className="bo-badge">
                                  {record?.status === "confirmed"
                                    ? "Validé ✓"
                                    : record?.status === "artist_declared"
                                    ? "Déclaré par l'artiste"
                                    : record?.status === "discrepancy"
                                    ? "Écart signalé"
                                    : "En attente"}
                                </span>
                              </div>
                              <div className="bo-muted" style={{ fontSize: "0.88rem" }}>
                                {formatItems(a.expectedItems)}
                              </div>
                              {record?.artist_note && (
                                <div className="bo-banner bo-banner-info">
                                  Note artiste : {record.artist_note}
                                </div>
                              )}
                              <div className="bo-row" style={{ gap: 8 }}>
                                <button
                                  type="button"
                                  className="bo-btn bo-btn-primary"
                                  disabled={busy}
                                  onClick={() =>
                                    handleConfirm(v.id, day, a.expectedItems, a.applicationId)
                                  }
                                >
                                  {record?.status === "confirmed" ? "Validé ✓" : "Confirmer"}
                                </button>
                                <button
                                  type="button"
                                  className="bo-btn bo-btn-secondary"
                                  onClick={() => setDiscKey(rowKey)}
                                >
                                  Signaler un écart
                                </button>
                              </div>
                              {discKey === rowKey && (
                                <div className="bo-card bo-stack" style={{ background: "#fff9f5" }}>
                                  <select
                                    className="bo-input"
                                    value={discType}
                                    onChange={(e) =>
                                      setDiscType(e.target.value as "missing" | "damaged" | "other")
                                    }
                                  >
                                    <option value="missing">Manquant</option>
                                    <option value="damaged">Abîmé</option>
                                    <option value="other">Autre</option>
                                  </select>
                                  <input
                                    className="bo-input"
                                    value={discNote}
                                    onChange={(e) => setDiscNote(e.target.value)}
                                    placeholder="Ex. 1 chaise pliante manquante…"
                                  />
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => handlePhotoFile(e.target.files?.[0])}
                                  />
                                  <button
                                    type="button"
                                    className="bo-btn bo-btn-primary"
                                    disabled={busy}
                                    onClick={() =>
                                      handleReportDiscrepancy(v.id, day, a.expectedItems, a.applicationId)
                                    }
                                  >
                                    Envoyer le signalement
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </>
        )}
      </main>
      </div>
    </div>
  );
};
