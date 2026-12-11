// L3.6 — Gestion des concerts côté Orga (maquette V4-Orga-Concerts).
// 7 créneaux/jour (30 min concert, 15 min pause), validation ou refus d'un créneau choisi,
// et liste des ensembles encore sans créneau.

import React, { useEffect, useMemo, useState } from "react";
import {
  decideConcertBooking,
  fetchConcertSlots,
  type BoConcertSlotsResponse,
} from "../client/boClient";

function fmtTime(hhmm: string): string {
  return hhmm.replace(":", " h ").replace(" h 00", " h");
}

export function BoOrgaConcerts() {
  const [data, setData] = useState<BoConcertSlotsResponse | null>(null);
  const [day, setDay] = useState<"sat" | "sun">("sat");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    const res = await fetchConcertSlots();
    setData(res);
  }

  useEffect(() => {
    let cancelled = false;
    fetchConcertSlots()
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Impossible de charger les concerts.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const daySlots = useMemo(
    () => (data?.slots ?? []).filter((s) => s.day_code === day),
    [data, day]
  );

  const validatedCount = daySlots.filter((s) => s.booking?.status === "validated").length;
  const toValidateCount = daySlots.filter((s) => s.booking?.status === "chosen").length;
  const freeCount = daySlots.filter((s) => !s.taken).length;

  async function handleDecide(bookingId: string, decision: "validated" | "refused") {
    setError(null);
    setSaving(true);
    try {
      await decideConcertBooking(bookingId, decision);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de mettre à jour ce créneau.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <header className="bo-top">
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span className="bo-h" style={{ fontSize: 18, fontWeight: 700 }}>Concerts · Cour ovale</span>
          <span style={{ fontSize: 12, color: "#c9d0e6" }}>30 min de concert, 15 min de pause</span>
        </div>
        <span className="bo-pill" style={{ background: "#33406a", color: "#ffffff" }}>Orga</span>
      </header>

      <main style={{ padding: "16px 16px 90px", display: "flex", flexDirection: "column", gap: 14 }}>
        {error && <div className="bo-alert-error" role="alert">{error}</div>}
        {loading && <span className="bo-hint">Chargement des créneaux…</span>}

        {!loading && data && (
          <>
            {/* Onglets Samedi / Dimanche */}
            <div style={{ display: "flex", border: "1px solid #d6d2c4", borderRadius: 12, overflow: "hidden" }}>
              {(
                [
                  ["sat", "Samedi 19"],
                  ["sun", "Dimanche 20"],
                ] as const
              ).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setDay(code)}
                  style={{
                    flex: 1,
                    height: 44,
                    border: 0,
                    font: "inherit",
                    fontSize: 15,
                    fontWeight: 600,
                    background: day === code ? "#1a2138" : "#ffffff",
                    color: day === code ? "#ffffff" : "#1a2138",
                    cursor: "pointer",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Compteurs */}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <span className="bo-pill" style={{ background: "#dcf1e1", color: "#1e6b34" }}>
                {validatedCount} validés
              </span>
              <span className="bo-pill" style={{ background: "#fdecc8", color: "#6b4000" }}>
                {toValidateCount} à valider
              </span>
              <span className="bo-pill" style={{ background: "#e6ebf7", color: "#33406a" }}>
                {freeCount} libres
              </span>
            </div>

            {/* Liste des 7 créneaux */}
            <div className="bo-list">
              {daySlots.map((slot) => {
                const pending = slot.booking?.status === "chosen";
                const validated = slot.booking?.status === "validated";
                return (
                  <div
                    key={slot.id}
                    className="bo-li"
                    style={{
                      flexDirection: "column",
                      alignItems: "stretch",
                      gap: 10,
                      background: pending ? "#fff9ef" : "#ffffff",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <span style={{ fontWeight: 700, fontSize: 14, color: "#33406a", minWidth: 106 }}>
                        {fmtTime(slot.start_time)} – {fmtTime(slot.end_time)}
                      </span>
                      <span style={{ flexGrow: 1, fontWeight: slot.taken ? 600 : 400, color: slot.taken ? "#1a2138" : "#8b92a6" }}>
                        {slot.booking?.ensembleName || "Libre"}
                      </span>
                      {validated && (
                        <span className="bo-pill" style={{ background: "#dcf1e1", color: "#1e6b34" }}>
                          Validé
                        </span>
                      )}
                      {pending && (
                        <span className="bo-pill" style={{ background: "#fdecc8", color: "#6b4000" }}>
                          Choisi · à valider
                        </span>
                      )}
                    </div>

                    {pending && slot.booking && (
                      <div style={{ display: "flex", gap: 8 }}>
                        <button
                          type="button"
                          className="bo-btn bo-btn-p"
                          style={{ minHeight: 40, fontSize: 14, padding: "0 16px" }}
                          disabled={saving}
                          onClick={() => void handleDecide(slot.booking!.id, "validated")}
                        >
                          Valider
                        </button>
                        <button
                          type="button"
                          className="bo-btn bo-btn-s"
                          style={{ minHeight: 40, fontSize: 14, padding: "0 14px" }}
                          disabled={saving}
                          onClick={() => void handleDecide(slot.booking!.id, "refused")}
                        >
                          Proposer un autre
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Ensembles sans créneau */}
            {data.unbookedEnsembles.length > 0 && (
              <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span className="bo-k">Sans créneau · {data.unbookedEnsembles.length} ensemble(s)</span>
                <div className="bo-list">
                  {data.unbookedEnsembles.map((ens) => (
                    <div key={ens.applicationId} className="bo-li" style={{ justifyContent: "space-between" }}>
                      <strong>{ens.displayName}</strong>
                      <span className="bo-hint">En attente de choix</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}
