// L3.6 — Choix du créneau de concert côté ensemble (maquette V4-Creneau).
// Premier arrivé, premier servi : les créneaux pris sont grisés, choix « en attente de validation ».

import React, { useEffect, useMemo, useState } from "react";
import {
  bookConcertSlot,
  fetchConcertSlots,
  type BoConcertSlotsResponse,
} from "../client/boClient";

interface BoArtistConcertSlotProps {
  profileId: string;
}

function fmtTime(hhmm: string): string {
  return hhmm.replace(":", " h ").replace(" h 00", " h");
}

export function BoArtistConcertSlot({ profileId }: BoArtistConcertSlotProps) {
  const [data, setData] = useState<BoConcertSlotsResponse | null>(null);
  const [day, setDay] = useState<"sat" | "sun">("sat");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    const res = await fetchConcertSlots(profileId);
    setData(res);
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchConcertSlots(profileId)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Impossible de charger les créneaux.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const mySlot = useMemo(
    () => (data?.slots ?? []).find((s) => s.isMine) ?? null,
    [data]
  );

  const daySlots = useMemo(
    () => (data?.slots ?? []).filter((s) => s.day_code === day),
    [data, day]
  );

  async function handleChoose(slotId: string) {
    if (!data?.myApplicationId) return;
    setError(null);
    setSaving(true);
    try {
      await bookConcertSlot(slotId, data.myApplicationId);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de choisir ce créneau.");
      await reload().catch(() => undefined);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <span className="bo-hint">Chargement des créneaux de concert…</span>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <h2 className="bo-h" style={{ margin: 0, fontSize: 26, fontWeight: 600 }}>
          Votre créneau de concert
        </h2>
        <span style={{ fontSize: 15, color: "#3d4459" }}>
          Cour ovale · 30 min de concert, 15 min de pause entre deux groupes.
        </span>
      </div>

      {error && <div className="bo-alert-error" role="alert">{error}</div>}

      {mySlot && mySlot.booking && (
        <div
          className={mySlot.booking.status === "validated" ? "bo-alert-ok" : "bo-warn-box"}
          style={{ gap: 4 }}
        >
          <span className="bo-k" style={{ color: mySlot.booking.status === "validated" ? "#1e6b34" : "#8a4b00" }}>
            {mySlot.booking.status === "validated"
              ? "Créneau validé"
              : "Votre choix · en attente de validation"}
          </span>
          <strong style={{ fontSize: 17 }}>
            {mySlot.day_code === "sat" ? "Samedi 19 sept." : "Dimanche 20 sept."} ·{" "}
            {fmtTime(mySlot.start_time)} – {fmtTime(mySlot.end_time)}
          </strong>
          {mySlot.booking.status !== "validated" && (
            <span className="bo-hint" style={{ color: "#6b4a1e" }}>
              L'organisation confirme sous quelques jours. Vous recevrez une notification.
            </span>
          )}
        </div>
      )}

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

      <div className="bo-list">
        {daySlots.map((slot) => {
          const isOtherTaken = slot.taken && !slot.isMine;
          return (
            <div
              key={slot.id}
              className="bo-li"
              style={{
                justifyContent: "space-between",
                background: isOtherTaken ? "#f6f3ea" : slot.isMine ? "#fff9ef" : "#ffffff",
              }}
            >
              <span style={{ fontWeight: 700, color: isOtherTaken ? "#8b92a6" : "#1a2138" }}>
                {fmtTime(slot.start_time)} – {fmtTime(slot.end_time)}
              </span>

              {slot.isMine ? (
                <span className="bo-pill" style={{ background: "#1a2138", color: "#ffffff" }}>
                  Votre choix
                </span>
              ) : isOtherTaken ? (
                <span className="bo-hint">Déjà pris</span>
              ) : (
                <button
                  type="button"
                  className="bo-btn bo-btn-s"
                  style={{ minHeight: 38, fontSize: 14, padding: "0 14px" }}
                  disabled={saving || mySlot?.booking?.status === "validated"}
                  onClick={() => void handleChoose(slot.id)}
                >
                  Choisir
                </button>
              )}
            </div>
          );
        })}
      </div>

      <span className="bo-hint">
        Un seul créneau par groupe. Vous pouvez changer d'avis tant que l'organisation n'a pas validé.
      </span>
    </div>
  );
}
