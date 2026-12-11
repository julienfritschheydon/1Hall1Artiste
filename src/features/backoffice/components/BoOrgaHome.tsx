// L2.7 — Accueil Orga « Où en est-on ? » (maquette V4-Orga-Accueil).
// Étape en cours et avancement, en retard (avec bouton Relancer), messages/demandes,
// choses à valider, et ce qui part bientôt tout seul.

import React, { useEffect, useState } from "react";
import {
  fetchOrgaHome,
  remindOrgaTask,
  type BoOrgaHomeResponse,
} from "../client/boClient";

interface BoOrgaHomeProps {
  onNavigateTab: (tab: "accueil" | "artistes" | "concerts" | "materiel" | "deroule") => void;
  onOpenLegacyAdmin: () => void;
}

export function BoOrgaHome({ onNavigateTab, onOpenLegacyAdmin }: BoOrgaHomeProps) {
  const [data, setData] = useState<BoOrgaHomeResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [remindedIds, setRemindedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;
    fetchOrgaHome()
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Impossible de charger le tableau de bord.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleRemind(taskId: string) {
    setError(null);
    try {
      await remindOrgaTask(taskId);
      setRemindedIds((prev) => ({ ...prev, [taskId]: true }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de la relance.");
    }
  }

  const jLabel =
    data?.edition.daysUntilFestival !== null && data?.edition.daysUntilFestival !== undefined
      ? data.edition.daysUntilFestival >= 0
        ? ` · J-${data.edition.daysUntilFestival}`
        : ` · J+${Math.abs(data.edition.daysUntilFestival)}`
      : "";

  return (
    <>
      <header className="bo-top">
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span className="bo-h" style={{ fontSize: 18, fontWeight: 700 }}>Où en est-on ?</span>
          <span style={{ fontSize: 12, color: "#c9d0e6" }}>
            Édition {data?.edition.year ?? 2027}
            {jLabel}
          </span>
        </div>
        <button
          type="button"
          className="bo-pill"
          style={{ border: 0, background: "#33406a", color: "#ffffff", cursor: "pointer" }}
          onClick={onOpenLegacyAdmin}
          title="Ouvrir les outils site public (/admin)"
        >
          Orga · Site public
        </button>
      </header>

      <main style={{ padding: "16px 16px 90px", display: "flex", flexDirection: "column", gap: 18 }}>
        {loading && <span className="bo-hint">Chargement…</span>}
        {error && <div className="bo-alert-error" role="alert">{error}</div>}

        {!loading && data && (
          <>
            {/* Étape en cours */}
            {data.currentStep && (
              <section className="bo-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span className="bo-k">Étape en cours</span>
                <strong style={{ fontSize: 17 }}>{data.currentStep.title}</strong>
                {data.currentStep.totalCount > 0 ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ flexGrow: 1, height: 8, borderRadius: 4, background: "#efe9da", overflow: "hidden" }}>
                      <div
                        style={{
                          width: `${Math.round(
                            (data.currentStep.doneCount / data.currentStep.totalCount) * 100
                          )}%`,
                          height: 8,
                          borderRadius: 4,
                          background: "#1e6b34",
                        }}
                      />
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700 }}>
                      {data.currentStep.doneCount} / {data.currentStep.totalCount}
                    </span>
                  </div>
                ) : (
                  <span className="bo-hint">Aucune tâche ouverte pour l'instant.</span>
                )}
              </section>
            )}

            {/* En retard */}
            <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span className="bo-k" style={{ color: data.overdueTotal > 0 ? "#a4281b" : undefined }}>
                  En retard · {data.overdueTotal}
                </span>
                <button
                  type="button"
                  className="bo-link"
                  style={{ padding: 0, minHeight: 32 }}
                  onClick={() => onNavigateTab("artistes")}
                >
                  Tout voir
                </button>
              </div>
              {data.overdueTasks.length === 0 ? (
                <div className="bo-card">
                  <span className="bo-hint">Personne n'est en retard aujourd'hui.</span>
                </div>
              ) : (
                <div className="bo-list">
                  {data.overdueTasks.map((t) => {
                    const sent = Boolean(remindedIds[t.id]);
                    return (
                      <div key={t.id} className="bo-li" style={{ justifyContent: "space-between" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                          <strong style={{ fontSize: 15 }}>{t.personName}</strong>
                          <span className="bo-hint">
                            {t.stepTitle}
                            {t.remindersSent > 0 ? " · déjà relancé·e" : ""}
                            {t.preferredChannel === "email" ? " · par e-mail" : ""}
                          </span>
                        </div>
                        <button
                          type="button"
                          className={sent ? "bo-btn bo-btn-s" : "bo-btn bo-btn-p"}
                          style={{ minHeight: 38, fontSize: 14, padding: "0 14px" }}
                          disabled={sent}
                          onClick={() => void handleRemind(t.id)}
                        >
                          {sent ? "Relancé" : "Relancer"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* À valider */}
            <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span className="bo-k">À valider</span>
              <div className="bo-list">
                <button
                  type="button"
                  className="bo-li"
                  style={{ width: "100%", border: 0, background: "#ffffff", justifyContent: "space-between", cursor: "pointer" }}
                  onClick={() => onNavigateTab("artistes")}
                >
                  <span>{data.counts.submittedApplications} candidature(s) reçue(s) à examiner</span>
                  <span style={{ color: "#9aa1b5", fontSize: 20 }}>›</span>
                </button>
                <button
                  type="button"
                  className="bo-li"
                  style={{ width: "100%", border: 0, background: "#ffffff", justifyContent: "space-between", cursor: "pointer" }}
                  onClick={() => onNavigateTab("concerts")}
                >
                  <span>{data.counts.pendingConcertSlots} créneau(x) de concert à valider</span>
                  <span style={{ color: "#9aa1b5", fontSize: 20 }}>›</span>
                </button>
              </div>
            </section>

            {/* Demandes de changement d'e-mail (micro-flux V4-Connexion) */}
            {data.pendingRecoveries.length > 0 && (
              <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span className="bo-k">Changements d'e-mail demandés · {data.counts.pendingRecoveries}</span>
                <div className="bo-list">
                  {data.pendingRecoveries.map((r) => (
                    <div key={r.id} className="bo-li" style={{ flexDirection: "column", alignItems: "flex-start", gap: 2 }}>
                      <strong>{r.artist_name}</strong>
                      <span className="bo-hint">
                        {r.old_email} → <strong>{r.new_email}</strong>
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Part bientôt, tout seul */}
            <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span className="bo-k">Part bientôt, tout seul</span>
                <button
                  type="button"
                  className="bo-link"
                  style={{ padding: 0, minHeight: 32 }}
                  onClick={() => onNavigateTab("deroule")}
                >
                  Déroulé
                </button>
              </div>
              <div className="bo-list">
                {data.upcomingSteps.map((s) => (
                  <div key={s.id} className="bo-li" style={{ alignItems: "flex-start" }}>
                    <span style={{ width: 64, flexShrink: 0, fontSize: 13, fontWeight: 700, color: "#33406a" }}>
                      {s.whenLabel}
                    </span>
                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <strong style={{ fontSize: 15 }}>{s.title}</strong>
                      <span className="bo-hint">
                        {s.targetRole === "artist"
                          ? "Artistes retenus"
                          : s.targetRole === "referent"
                          ? "Référents de lieu"
                          : "Équipe orga"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </>
  );
}
