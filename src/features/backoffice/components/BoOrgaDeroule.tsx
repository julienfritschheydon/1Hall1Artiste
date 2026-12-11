// L2.6 — Écran Déroulé orga (maquette V4-Orga-Deroule).
// Liste dépliable des étapes, texte de notification avec aperçu interpolé,
// activer/désactiver, éditer, ajouter une étape, et « M'envoyer un test ».

import React, { useEffect, useState } from "react";
import {
  fetchOrgaWorkflow,
  saveOrgaWorkflowStep,
  sendOrgaWorkflowTest,
  type BoWorkflowStep,
} from "../client/boClient";

const ROLE_BADGE: Record<BoWorkflowStep["target_role"], { label: string; bg: string; fg: string }> = {
  artist: { label: "Artistes", bg: "#e6ebf7", fg: "#33406a" },
  referent: { label: "Référents", bg: "#dcf1e1", fg: "#1e6b34" },
  orga: { label: "Orga", bg: "#fdecc8", fg: "#6b4000" },
};

function previewTemplate(tpl: string): string {
  return String(tpl || "")
    .replace(/\{prénom\}/gi, "Claire")
    .replace(/\{lieu\}/gi, "8 quai Turenne")
    .replace(/\{matériel\}/gi, "1 table · 2 chaises · 3 grilles")
    .replace(/\{référent\}/gi, "Hélène D.")
    .replace(/\{date\}/gi, "15 avril");
}

function formatWhenShort(step: BoWorkflowStep): string {
  if (step.trigger_type === "event") {
    if (step.trigger_event === "application_submitted") return "Février";
    if (step.trigger_event === "placement_proposed" || step.trigger_event === "concert_retained") {
      return "Placement";
    }
    if (step.trigger_event === "order_frozen") return "Arbitrage";
    return "Événement";
  }
  if (step.trigger_date_field === "equipment_open_at") return "1er avril";
  if (step.trigger_date_field === "prep_j30_at") return "20 août";
  if (step.trigger_date_field === "festival_day1_date" && step.trigger_offset_days === -7) return "J-7";
  if (step.trigger_date_field === "delivery_date") return "Ven. 18";
  if (step.trigger_date_field === "festival_day1_date") return "Sam. 19";
  if (step.trigger_date_field === "festival_day2_date") return "Dim. 20";
  if (step.trigger_date_field === "return_date") return "Lun. 21";
  return "À date";
}

function formatRelance(step: BoWorkflowStep): string {
  const parts: string[] = [];
  if (step.reminder_after_days !== null) parts.push(`Relance à J+${step.reminder_after_days}`);
  if (step.email_fallback_after_days !== null) parts.push(`e-mail secours à J+${step.email_fallback_after_days}`);
  if (step.alert_orga_after_days !== null) parts.push(`alerte orga à J+${step.alert_orga_after_days}`);
  return parts.length > 0 ? parts.join(" ; ") : "Aucune";
}

export function BoOrgaDeroule() {
  const [steps, setSteps] = useState<BoWorkflowStep[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Partial<BoWorkflowStep> | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchOrgaWorkflow()
      .then((res) => {
        if (cancelled) return;
        setSteps(res.steps);
        if (res.steps.length > 0) setOpenId(res.steps[0].id);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Impossible de charger le déroulé.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleToggleActive(step: BoWorkflowStep) {
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      const res = await saveOrgaWorkflowStep({ ...step, active: !step.active });
      setSteps((prev) => prev.map((s) => (s.id === step.id ? res.step : s)));
      setFeedback(res.step.active ? `Étape « ${res.step.title} » activée.` : `Étape « ${res.step.title} » désactivée.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de mise à jour.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || !editing.title?.trim()) return;
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      const res = await saveOrgaWorkflowStep({
        ...editing,
        title: editing.title.trim(),
      });
      setSteps((prev) => {
        const exists = prev.some((s) => s.id === res.step.id);
        return exists ? prev.map((s) => (s.id === res.step.id ? res.step : s)) : [...prev, res.step];
      });
      setOpenId(res.step.id);
      setEditing(null);
      setFeedback(`Étape « ${res.step.title} » enregistrée.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer l'étape.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSendTest(stepId: string) {
    setError(null);
    setFeedback(null);
    try {
      const res = await sendOrgaWorkflowTest(stepId);
      setFeedback(
        res.skipped
          ? `Test simulé en local : « ${res.preview} »`
          : `Notification de test envoyée à votre adresse e-mail.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'envoi de test.");
    }
  }

  return (
    <>
      <header className="bo-top">
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span className="bo-h" style={{ fontSize: 18, fontWeight: 700 }}>Le déroulé</span>
          <span style={{ fontSize: 12, color: "#c9d0e6" }}>
            {steps.length} étapes · les rappels partent seuls
          </span>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              title: "",
              target_role: "artist",
              action_label: "",
              notification_template: "{prénom}, ",
              reminder_after_days: 7,
              email_fallback_after_days: 3,
              alert_orga_after_days: 10,
              active: true,
            })
          }
          style={{
            minHeight: 38,
            padding: "0 12px",
            borderRadius: 8,
            border: "1px solid #4a5680",
            background: "transparent",
            color: "#ffffff",
            font: "inherit",
            fontSize: 14,
            cursor: "pointer",
          }}
        >
          + Étape
        </button>
      </header>

      <main style={{ padding: "14px 16px 90px", display: "flex", flexDirection: "column", gap: 12 }}>
        <span className="bo-hint" style={{ fontSize: 14 }}>
          Une relance ne part que si la tâche n'est pas faite. Touchez une étape pour la modifier.
        </span>

        {feedback && <div className="bo-alert-ok" role="status">{feedback}</div>}
        {error && <div className="bo-alert-error" role="alert">{error}</div>}

        {/* Formulaire d'édition / ajout d'étape */}
        {editing && (
          <form onSubmit={handleSaveEdit} className="bo-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <strong className="bo-h" style={{ fontSize: 18 }}>
              {editing.id ? "Modifier l'étape" : "Nouvelle étape"}
            </strong>
            <div>
              <label className="bo-lbl" htmlFor="wf-title">Titre</label>
              <input
                id="wf-title"
                className="bo-inp"
                required
                value={editing.title || ""}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
            </div>
            <div>
              <label className="bo-lbl" htmlFor="wf-role">Destinataires</label>
              <select
                id="wf-role"
                className="bo-inp"
                value={editing.target_role || "artist"}
                onChange={(e) =>
                  setEditing({ ...editing, target_role: e.target.value as BoWorkflowStep["target_role"] })
                }
              >
                <option value="artist">Artistes</option>
                <option value="referent">Référents</option>
                <option value="orga">Orga</option>
              </select>
            </div>
            <div>
              <label className="bo-lbl" htmlFor="wf-action">Action demandée</label>
              <input
                id="wf-action"
                className="bo-inp"
                value={editing.action_label || ""}
                onChange={(e) => setEditing({ ...editing, action_label: e.target.value })}
              />
            </div>
            <div>
              <label className="bo-lbl" htmlFor="wf-tpl">Texte de notification</label>
              <textarea
                id="wf-tpl"
                className="bo-ta"
                rows={3}
                value={editing.notification_template || ""}
                onChange={(e) => setEditing({ ...editing, notification_template: e.target.value })}
              />
              <span className="bo-hint">
                Variables : {"{prénom}"} {"{lieu}"} {"{matériel}"} {"{référent}"} {"{date}"}
              </span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
              <div>
                <label className="bo-hint" htmlFor="wf-rem">Relance (j)</label>
                <input
                  id="wf-rem"
                  className="bo-inp"
                  type="number"
                  min={0}
                  value={editing.reminder_after_days ?? ""}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      reminder_after_days: e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                />
              </div>
              <div>
                <label className="bo-hint" htmlFor="wf-fb">E-mail (j)</label>
                <input
                  id="wf-fb"
                  className="bo-inp"
                  type="number"
                  min={0}
                  value={editing.email_fallback_after_days ?? ""}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      email_fallback_after_days: e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                />
              </div>
              <div>
                <label className="bo-hint" htmlFor="wf-al">Alerte orga (j)</label>
                <input
                  id="wf-al"
                  className="bo-inp"
                  type="number"
                  min={0}
                  value={editing.alert_orga_after_days ?? ""}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      alert_orga_after_days: e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                />
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="bo-btn bo-btn-s" style={{ flex: 1 }} onClick={() => setEditing(null)}>
                Annuler
              </button>
              <button type="submit" className="bo-btn bo-btn-p" style={{ flex: 2 }} disabled={saving}>
                {saving ? "Enregistrement…" : "Enregistrer"}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <span className="bo-hint">Chargement du déroulé…</span>
        ) : (
          <div className="bo-list">
            {steps.map((step) => {
              const isOpen = openId === step.id;
              const badge = ROLE_BADGE[step.target_role] ?? ROLE_BADGE.artist;
              return (
                <div key={step.id} style={{ borderTop: "1px solid #f0ebdd", opacity: step.active ? 1 : 0.6 }}>
                  <button
                    type="button"
                    onClick={() => setOpenId(isOpen ? null : step.id)}
                    aria-expanded={isOpen}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      width: "100%",
                      minHeight: 52,
                      padding: "8px 14px",
                      border: 0,
                      background: isOpen ? "#fff6ef" : "#ffffff",
                      boxShadow: isOpen ? "inset 3px 0 0 #ff7a45" : "none",
                      font: "inherit",
                      fontSize: 15,
                      color: "#1a2138",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <span style={{ width: 72, flexShrink: 0, fontSize: 13, fontWeight: 700, color: "#33406a" }}>
                      {formatWhenShort(step)}
                    </span>
                    <span className="bo-pill" style={{ background: badge.bg, color: badge.fg }}>
                      {badge.label}
                    </span>
                    <span style={{ flexGrow: 1, minWidth: 0, fontWeight: 600 }}>
                      {step.title}
                      {!step.active && " (désactivée)"}
                    </span>
                    <span style={{ color: "#9aa1b5", fontSize: 14 }} aria-hidden="true">
                      {isOpen ? "▲" : "▼"}
                    </span>
                  </button>

                  {isOpen && (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 12,
                        padding: "4px 14px 16px",
                        background: "#fff6ef",
                        boxShadow: "inset 3px 0 0 #ff7a45",
                      }}
                    >
                      <div>
                        <div className="bo-k">Action demandée</div>
                        <div style={{ fontSize: 15 }}>{step.action_label || "Information"}</div>
                      </div>
                      <div>
                        <div className="bo-k">Si pas fait</div>
                        <div style={{ fontSize: 15 }}>{formatRelance(step)}</div>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        <div className="bo-k">Notification</div>
                        <div
                          style={{
                            display: "flex",
                            gap: 10,
                            padding: "10px 12px",
                            borderRadius: 12,
                            background: "#ffffff",
                            boxShadow: "0 2px 10px rgba(26,33,56,0.10)",
                          }}
                        >
                          <div
                            className="bo-h"
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 8,
                              background: "#1a2138",
                              color: "#ff9d6e",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontWeight: 700,
                              fontSize: 13,
                              flexShrink: 0,
                            }}
                          >
                            1H
                          </div>
                          <span style={{ fontSize: 14, lineHeight: 1.35 }}>
                            {previewTemplate(step.notification_template || step.title)}
                          </span>
                        </div>
                      </div>

                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="bo-btn bo-btn-s"
                          style={{ minHeight: 40, fontSize: 14, padding: "0 14px" }}
                          onClick={() => setEditing(step)}
                        >
                          Modifier
                        </button>
                        <button
                          type="button"
                          className="bo-btn bo-btn-s"
                          style={{ minHeight: 40, fontSize: 14, padding: "0 14px" }}
                          onClick={() => void handleSendTest(step.id)}
                        >
                          M'envoyer un test
                        </button>
                        <button
                          type="button"
                          className="bo-btn bo-btn-s"
                          style={{ minHeight: 40, fontSize: 14, padding: "0 14px" }}
                          disabled={saving}
                          onClick={() => void handleToggleActive(step)}
                        >
                          {step.active ? "Désactiver" : "Activer"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}
