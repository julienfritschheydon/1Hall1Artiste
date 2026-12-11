// L3.1 — Sélection des candidatures une fiche à la fois (maquette V4-Orga-Selection, sans IA).
// Non / Peut-être / Retenir, note interne, compteurs par statut et équilibre déterministe.
// Rien n'est envoyé avant le clic explicite sur « Annoncer les résultats ».

import React, { useEffect, useMemo, useState } from "react";
import {
  announceSelectionResults,
  decideSelection,
  fetchOrgaSelection,
  type BoSelectionCandidate,
  type BoSelectionListResponse,
} from "../client/boClient";

type FilterStatus = "submitted" | "retained" | "maybe" | "rejected";

function formatDays(mode: BoSelectionCandidate["days_mode"]): string {
  if (mode === "sat") return "Samedi seulement";
  if (mode === "sun") return "Dimanche seulement";
  return "Les deux jours";
}

export function BoOrgaSelection() {
  const [data, setData] = useState<BoSelectionListResponse | null>(null);
  const [filter, setFilter] = useState<FilterStatus>("submitted");
  const [index, setIndex] = useState<number>(0);
  const [note, setNote] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [confirmAnnounce, setConfirmAnnounce] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    setError(null);
    const res = await fetchOrgaSelection();
    setData(res);
  }

  useEffect(() => {
    let cancelled = false;
    fetchOrgaSelection()
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Impossible de charger la sélection.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    if (!data) return [];
    return data.candidates.filter((c) => c.status === filter);
  }, [data, filter]);

  const current = filtered[index] ?? filtered[0] ?? null;

  useEffect(() => {
    setNote(current?.internal_note || "");
  }, [current?.id, current?.internal_note]);

  async function handleDecide(nextStatus: FilterStatus) {
    if (!current) return;
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      await decideSelection({
        applicationId: current.id,
        status: nextStatus,
        internalNote: note,
      });
      await reload();
      setIndex((prev) => (prev >= filtered.length - 1 ? 0 : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer la décision.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAnnounce() {
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      const res = await announceSelectionResults();
      setConfirmAnnounce(false);
      await reload();
      setFeedback(
        `Résultats annoncés : ${res.notifiedRetained} retenu(s), ${res.notifiedRejected} refusé(s).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'annonce des résultats.");
    } finally {
      setSaving(false);
    }
  }

  const counts = data?.counts;
  const balanceEntries = Object.entries(data?.disciplineCounts ?? {}).sort((a, b) => b[1] - a[1]);

  return (
    <>
      <header className="bo-top">
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span className="bo-h" style={{ fontSize: 18, fontWeight: 700 }}>
            Sélection {data?.edition.year ?? 2027}
          </span>
          <span style={{ fontSize: 12, color: "#c9d0e6" }}>
            {counts ? `${counts.total} candidature(s) · réponse fin mars` : "Chargement…"}
          </span>
        </div>
        <span className="bo-pill" style={{ background: "#33406a", color: "#ffffff" }}>Orga</span>
      </header>

      <main style={{ padding: "14px 16px 90px", display: "flex", flexDirection: "column", gap: 12 }}>
        {loading && <span className="bo-hint">Chargement des candidatures…</span>}
        {error && <div className="bo-alert-error" role="alert">{error}</div>}
        {feedback && <div className="bo-alert-ok" role="status">{feedback}</div>}

        {!loading && data && counts && (
          <>
            {/* Filtres compteurs cliquables */}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {(
                [
                  ["submitted", `À voir · ${counts.toReview}`, "#1a2138", "#ffffff"],
                  ["retained", `Retenus · ${counts.retained}`, "#dcf1e1", "#1e6b34"],
                  ["maybe", `Peut-être · ${counts.maybe}`, "#fdecc8", "#6b4000"],
                  ["rejected", `Non · ${counts.rejected}`, "#eceef3", "#4b5268"],
                ] as const
              ).map(([st, label, bg, fg]) => {
                const active = filter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    className="bo-pill"
                    aria-pressed={active}
                    onClick={() => {
                      setFilter(st);
                      setIndex(0);
                    }}
                    style={{
                      height: 34,
                      padding: "0 12px",
                      fontSize: 13,
                      border: active ? "2px solid #1a2138" : "1px solid transparent",
                      background: bg,
                      color: fg,
                      cursor: "pointer",
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Équilibre déterministe des retenus */}
            {balanceEntries.length > 0 && (
              <div className="bo-card" style={{ padding: "10px 14px", display: "flex", flexDirection: "column", gap: 4 }}>
                <span className="bo-k">Équilibre des retenus</span>
                <span style={{ fontSize: 14 }}>
                  {balanceEntries.map(([k, v]) => `${k} ${v}`).join(" · ")}
                </span>
              </div>
            )}

            {/* Fiche courante */}
            {!current ? (
              <div className="bo-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <strong className="bo-h" style={{ fontSize: 19 }}>Aucune fiche dans cette colonne</strong>
                <span className="bo-hint">
                  Touchez un autre compteur ci-dessus pour consulter les autres candidatures.
                </span>
              </div>
            ) : (
              <>
                <div className="bo-card" style={{ padding: 0, overflow: "hidden" }}>
                  <div
                    style={{
                      height: 180,
                      background: "#d9cdb4",
                      position: "relative",
                      display: "flex",
                      alignItems: "flex-end",
                      justifyContent: "space-between",
                      padding: "10px 12px",
                      boxSizing: "border-box",
                    }}
                  >
                    {current.photo_path && (
                      <img
                        src={current.photo_path}
                        alt={current.display_name}
                        style={{
                          position: "absolute",
                          inset: 0,
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                        }}
                      />
                    )}
                    <span
                      className="bo-pill"
                      style={{ position: "relative", background: "rgba(26,33,56,0.75)", color: "#ffffff" }}
                    >
                      {Math.min(index + 1, filtered.length)} sur {filtered.length}
                    </span>
                    {filtered.length > 1 && (
                      <div style={{ position: "relative", display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          className="bo-pill"
                          style={{ border: 0, background: "rgba(26,33,56,0.75)", color: "#ffffff", cursor: "pointer" }}
                          onClick={() => setIndex((i) => (i - 1 + filtered.length) % filtered.length)}
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          className="bo-pill"
                          style={{ border: 0, background: "rgba(26,33,56,0.75)", color: "#ffffff", cursor: "pointer" }}
                          onClick={() => setIndex((i) => (i + 1) % filtered.length)}
                        >
                          →
                        </button>
                      </div>
                    )}
                  </div>

                  <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                      <strong className="bo-h" style={{ fontSize: 22, fontWeight: 600 }}>
                        {current.display_name}
                      </strong>
                      {current.past_editions.length > 0 && (
                        <span className="bo-pill" style={{ background: "#e6ebf7", color: "#33406a" }}>
                          Venu en {current.past_editions.join(", ")}
                        </span>
                      )}
                    </div>

                    <span style={{ fontSize: 15, color: "#4a5d94", fontWeight: 600 }}>
                      {current.proposition_type}
                      {current.discipline ? ` · ${current.discipline.toLowerCase()}` : ""}
                    </span>

                    {current.presentation && (
                      <span style={{ fontSize: 14, lineHeight: 1.45, color: "#3d4459" }}>
                        {current.presentation}
                      </span>
                    )}

                    <div className="bo-list" style={{ borderRadius: 10 }}>
                      <div className="bo-li" style={{ padding: "8px 12px", fontSize: 14 }}>
                        <span style={{ width: 88, color: "#5b6478", flexShrink: 0 }}>Jours</span>
                        <strong>{formatDays(current.days_mode)}</strong>
                      </div>
                      {current.dispositions.length > 0 && (
                        <div className="bo-li" style={{ padding: "8px 12px", fontSize: 14 }}>
                          <span style={{ width: 88, color: "#5b6478", flexShrink: 0 }}>Disposition</span>
                          <strong>{current.dispositions.join(", ")}</strong>
                        </div>
                      )}
                      {(current.artwork_count !== null || current.artwork_format) && (
                        <div className="bo-li" style={{ padding: "8px 12px", fontSize: 14 }}>
                          <span style={{ width: 88, color: "#5b6478", flexShrink: 0 }}>Œuvres</span>
                          <strong>
                            {[
                              current.artwork_count !== null ? `${current.artwork_count}` : "",
                              current.artwork_format,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </strong>
                        </div>
                      )}
                      {current.desired_neighbor && (
                        <div className="bo-li" style={{ padding: "8px 12px", fontSize: 14 }}>
                          <span style={{ width: 88, color: "#5b6478", flexShrink: 0 }}>Voisin</span>
                          <strong>{current.desired_neighbor}</strong>
                        </div>
                      )}
                      {current.message_to_orga && (
                        <div className="bo-li" style={{ padding: "8px 12px", fontSize: 14 }}>
                          <span style={{ width: 88, color: "#5b6478", flexShrink: 0 }}>Message</span>
                          <span>{current.message_to_orga}</span>
                        </div>
                      )}
                    </div>

                    {(current.website || current.instagram) && (
                      <span className="bo-hint">
                        {[current.website, current.instagram].filter(Boolean).join(" · ")}
                      </span>
                    )}

                    <input
                      className="bo-inp"
                      style={{ height: 44, fontSize: 15 }}
                      aria-label="Note pour l'équipe"
                      placeholder="Note pour l'équipe (facultatif)"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </div>
                </div>

                {/* Boutons de décision */}
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    className="bo-btn bo-btn-s"
                    style={{ flex: 1, padding: "0 8px" }}
                    disabled={saving}
                    onClick={() => void handleDecide("rejected")}
                  >
                    Non
                  </button>
                  <button
                    type="button"
                    className="bo-btn bo-btn-s"
                    style={{ flex: 1, padding: "0 8px" }}
                    disabled={saving}
                    onClick={() => void handleDecide("maybe")}
                  >
                    Peut-être
                  </button>
                  <button
                    type="button"
                    className="bo-btn bo-btn-p"
                    style={{ flex: 1.3, padding: "0 8px" }}
                    disabled={saving}
                    onClick={() => void handleDecide("retained")}
                  >
                    Retenir
                  </button>
                </div>
              </>
            )}

            <span className="bo-hint" style={{ textAlign: "center" }}>
              Rien n'est envoyé aux artistes avant que vous cliquiez « Annoncer les résultats ».
            </span>

            {/* Annonce groupée des résultats */}
            {counts.unnotified > 0 && (
              <div className="bo-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <strong style={{ fontSize: 15 }}>
                  {counts.unnotified} résultat(s) prêt(s) à envoyer
                </strong>
                {!confirmAnnounce ? (
                  <button
                    type="button"
                    className="bo-btn bo-btn-p"
                    onClick={() => setConfirmAnnounce(true)}
                  >
                    Annoncer les résultats ({counts.unnotified})
                  </button>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <span className="bo-hint">
                      Confirmez l'envoi par e-mail aux artistes retenus et refusés non encore prévenus.
                    </span>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        type="button"
                        className="bo-btn bo-btn-s"
                        style={{ flex: 1 }}
                        onClick={() => setConfirmAnnounce(false)}
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        className="bo-btn bo-btn-p"
                        style={{ flex: 2 }}
                        disabled={saving}
                        onClick={() => void handleAnnounce()}
                      >
                        {saving ? "Envoi…" : "Confirmer l'envoi"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}
