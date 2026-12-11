// L1.4 — Candidature envoyée (maquette V4-Envoyee).
// Affiche le récapitulatif, la possibilité de modifier jusqu'à la clôture réglable,
// et la frise « Et ensuite ? ».

import React from "react";
import { Check } from "lucide-react";
import type { BoApplicationDetail, BoEditionPublic } from "../client/boClient";

interface BoApplicationSentProps {
  application: BoApplicationDetail;
  edition: BoEditionPublic | null;
  onEdit: () => void;
  onBackToProfiles: () => void;
}

function formatDayMonth(iso: string | null | undefined, fallback: string): string {
  if (!iso) return fallback;
  try {
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return fallback;
    return dt.toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long",
      timeZone: "Europe/Paris",
    });
  } catch {
    return fallback;
  }
}

function formatDaysLabel(mode: BoApplicationDetail["days_mode"]): string {
  if (mode === "sat") return "Samedi";
  if (mode === "sun") return "Dimanche";
  return "Samedi et dimanche";
}

export function BoApplicationSent({
  application,
  edition,
  onEdit,
  onBackToProfiles,
}: BoApplicationSentProps) {
  const receivedLabel = formatDayMonth(application.submitted_at || application.updated_at, "aujourd'hui");
  const closeLabel = formatDayMonth(edition?.applications_close_at, "28 février");
  const isClosed = Boolean(
    edition?.applications_close_at &&
      Date.now() > new Date(edition.applications_close_at).getTime()
  );

  const nextSteps = [
    { when: "Fin mars", what: "Réponse par e-mail." },
    { when: "Si retenu·e", what: "Vous installez l'appli pour recevoir les rappels." },
    { when: "Avril", what: "Votre lieu, puis votre matériel." },
  ];

  return (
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
          Candidature envoyée
        </h1>
        <span style={{ fontSize: 15, lineHeight: 1.45, color: "#3d4459" }}>
          Reçue le {receivedLabel}.{" "}
          {isClosed
            ? "Les candidatures sont désormais closes."
            : `Vous pouvez la modifier jusqu'au ${closeLabel}.`}
        </span>
      </div>

      {/* Récapitulatif */}
      <div className="bo-list">
        <div className="bo-li">
          <span style={{ width: 84, color: "#5b6478", fontSize: 14, flexShrink: 0 }}>Proposition</span>
          <strong style={{ fontSize: 15 }}>
            {application.proposition_type}
            {application.discipline ? ` · ${application.discipline.toLowerCase()}` : ""}
          </strong>
        </div>
        <div className="bo-li">
          <span style={{ width: 84, color: "#5b6478", fontSize: 14, flexShrink: 0 }}>Jours</span>
          <strong style={{ fontSize: 15 }}>{formatDaysLabel(application.days_mode)}</strong>
        </div>
        {application.days_mode === "both" && (
          <div className="bo-li">
            <span style={{ width: 84, color: "#5b6478", fontSize: 14, flexShrink: 0 }}>Nuit</span>
            <strong style={{ fontSize: 15 }}>
              {application.night_storage_needed
                ? application.night_storage_details
                  ? `Stockage demandé (${application.night_storage_details})`
                  : "Stockage demandé"
                : "Je démonte et remporte"}
            </strong>
          </div>
        )}
      </div>

      {!isClosed && (
        <button type="button" className="bo-btn bo-btn-s" onClick={onEdit}>
          Modifier ma candidature
        </button>
      )}

      {/* Et ensuite ? */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <span className="bo-k">Et ensuite ?</span>
        <div className="bo-list" style={{ padding: "6px 14px" }}>
          {nextSteps.map((n) => (
            <div key={n.when} style={{ display: "flex", gap: 12, padding: "8px 0" }}>
              <span style={{ width: 76, flexShrink: 0, fontSize: 13, fontWeight: 700, color: "#33406a" }}>
                {n.when}
              </span>
              <span style={{ fontSize: 15, lineHeight: 1.4 }}>{n.what}</span>
            </div>
          ))}
        </div>
      </div>

      <button
        type="button"
        className="bo-link"
        style={{ alignSelf: "center" }}
        onClick={onBackToProfiles}
      >
        Retour à mes fiches
      </button>
    </main>
  );
}
