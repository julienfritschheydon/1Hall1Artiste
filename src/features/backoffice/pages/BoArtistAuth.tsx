// L1.1 — Connexion sans mot de passe (maquettes V4-Connexion & V4-Code).
// Flux : « Déjà participé ? » Oui/Non → e-mail → code à 6 chiffres (valable 15 min,
// renvoi après 45 s) → session longue sur le téléphone + lien « Je n'ai plus accès à cet e-mail ».

import React, { useEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";
import {
  BoClientError,
  fetchBoSession,
  logoutBoSession,
  requestOtpCode,
  submitEmailRecovery,
  verifyOtpCode,
  type BoApplicationDetail,
  type BoApplicationSummary,
  type BoArtistProfileSummary,
  type BoEditionPublic,
  type BoPerson,
} from "../client/boClient";
import { BoApplicationForm } from "../components/BoApplicationForm";
import { BoApplicationSent } from "../components/BoApplicationSent";
import { BoArtistHome } from "../components/BoArtistHome";
import { BoProfileFound, type ApplicationStartTarget } from "../components/BoProfileFound";
import "../theme.css";

type Step = "loading" | "email" | "code" | "recovery" | "authenticated" | "home" | "form" | "submitted";

function formatCloseDate(iso: string | null | undefined): string {
  if (!iso) return "28 février";
  try {
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return "28 février";
    return dt.toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long",
      timeZone: "Europe/Paris",
    });
  } catch {
    return "28 février";
  }
}

export default function BoArtistAuth() {
  const [step, setStep] = useState<Step>("loading");
  const [edition, setEdition] = useState<BoEditionPublic | null>(null);
  const [person, setPerson] = useState<BoPerson | null>(null);
  const [profiles, setProfiles] = useState<BoArtistProfileSummary[]>([]);
  const [applications, setApplications] = useState<BoApplicationSummary[]>([]);
  const [formTarget, setFormTarget] = useState<ApplicationStartTarget | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{
    profileId: string;
    application: BoApplicationDetail;
    displayName: string;
  } | null>(null);

  // V4-Connexion
  const [hasParticipated, setHasParticipated] = useState<boolean>(true);
  const [email, setEmail] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // V4-Code
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [cooldown, setCooldown] = useState<number>(0);
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);
  const digitRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Micro-flux « Je n'ai plus accès à cet e-mail »
  const [recArtistName, setRecArtistName] = useState("");
  const [recOldEmail, setRecOldEmail] = useState("");
  const [recNewEmail, setRecNewEmail] = useState("");
  const [recMessage, setRecMessage] = useState("");
  const [recSuccess, setRecSuccess] = useState(false);

  // Vérification de la session existante au chargement
  useEffect(() => {
    let cancelled = false;
    fetchBoSession()
      .then((res) => {
        if (cancelled) return;
        setEdition(res.edition);
        if (res.authenticated && res.person) {
          setPerson(res.person);
          const profs = res.artistProfiles ?? [];
          const apps = res.applications ?? [];
          setProfiles(profs);
          setApplications(apps);
          const hasRetained = apps.some((a) => a.status === "retained");
          setStep(hasRetained && profs.length > 0 ? "home" : "authenticated");
        } else {
          setStep("email");
        }
      })
      .catch(() => {
        if (!cancelled) setStep("email");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Compte à rebours 45 s avant renvoi du code
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const editionYear = edition?.year ?? 2027;
  const closeDateLabel = formatCloseDate(edition?.applications_close_at);

  const handleRequestCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setError("Indiquez votre adresse e-mail.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await requestOtpCode(trimmed);
      setCooldown(res.cooldownSeconds || 45);
      setDevCodeHint(res.devCode ?? null);
      setDigits(["", "", "", "", "", ""]);
      setStep("code");
      window.requestAnimationFrame(() => digitRefs.current[0]?.focus());
    } catch (err) {
      if (err instanceof BoClientError && err.code === "OTP_COOLDOWN" && err.retryAfterSeconds) {
        setCooldown(err.retryAfterSeconds);
        setStep("code");
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : "Impossible d'envoyer le code.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyCode = async (codeOverride?: string) => {
    setError(null);
    const fullCode = codeOverride ?? digits.join("");
    if (!/^\d{6}$/.test(fullCode)) {
      setError("Entrez les 6 chiffres reçus par e-mail.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await verifyOtpCode(email.trim(), fullCode);
      setPerson(res.person);
      setProfiles(res.artistProfiles ?? []);
      setApplications(res.applications ?? []);
      if (res.edition) setEdition(res.edition);
      setStep("authenticated");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Code invalide.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDigitChange = (index: number, rawValue: string) => {
    const clean = rawValue.replace(/\D/g, "");
    if (!clean) {
      const next = [...digits];
      next[index] = "";
      setDigits(next);
      return;
    }

    // Support du collage ou de l'auto-remplissage SMS/mail d'un code complet
    if (clean.length > 1) {
      const next = [...digits];
      for (let i = 0; i < 6 && i < clean.length; i++) {
        next[i] = clean[i];
      }
      setDigits(next);
      const focusIdx = Math.min(5, clean.length);
      digitRefs.current[focusIdx]?.focus();
      if (clean.length >= 6) {
        void handleVerifyCode(next.join(""));
      }
      return;
    }

    const next = [...digits];
    next[index] = clean;
    setDigits(next);
    if (index < 5) {
      digitRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      digitRefs.current[index - 1]?.focus();
    } else if (e.key === "Enter") {
      void handleVerifyCode();
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await submitEmailRecovery({
        artistName: recArtistName,
        oldEmail: recOldEmail,
        newEmail: recNewEmail,
        message: recMessage,
      });
      setRecSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'envoyer la demande.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setSubmitting(true);
    try {
      await logoutBoSession();
    } finally {
      setPerson(null);
      setProfiles([]);
      setApplications([]);
      setFormTarget(null);
      setSubmittedResult(null);
      setDigits(["", "", "", "", "", ""]);
      setStep("email");
      setSubmitting(false);
    }
  };

  return (
    <div className="bo-v4">
      <div className="bo-v4-shell">
        {/* Bandeau supérieur (masqué quand les écrans dédiés rendent leur propre en-tête V4) */}
        {step !== "authenticated" && step !== "home" && step !== "form" && (
          <header className="bo-top">
            {step === "code" || step === "recovery" ? (
              <button
                type="button"
                className="bo-top-back"
                onClick={() => {
                  setError(null);
                  setRecSuccess(false);
                  setStep("email");
                }}
              >
                ← Retour
              </button>
            ) : (
              <span className="bo-h" style={{ fontSize: 18, fontWeight: 700 }}>
                1 Hall 1 Artiste
              </span>
            )}
            <span style={{ fontSize: 13, color: "#c9d0e6" }}>Candidature {editionYear}</span>
          </header>
        )}

        {/* Chargement initial */}
        {step === "loading" && (
          <main style={{ padding: "48px 20px", textAlign: "center" }}>
            <span className="bo-hint">Vérification de votre session…</span>
          </main>
        )}

        {/* Écran 1 : V4-Connexion */}
        {step === "email" && (
          <main style={{ padding: "24px 20px", display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <h1 className="bo-h" style={{ margin: 0, fontSize: 28, fontWeight: 600 }}>
                Bienvenue
              </h1>
              <span style={{ fontSize: 15, lineHeight: 1.45, color: "#3d4459" }}>
                Candidatures ouvertes jusqu'au {closeDateLabel}.
              </span>
            </div>

            <div className="bo-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <strong style={{ fontSize: 17 }}>Avez-vous déjà participé à 1 Hall 1 Artiste&nbsp;?</strong>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className={hasParticipated ? "bo-chip on" : "bo-chip"}
                  aria-pressed={hasParticipated}
                  onClick={() => setHasParticipated(true)}
                >
                  Oui
                </button>
                <button
                  type="button"
                  className={!hasParticipated ? "bo-chip on" : "bo-chip"}
                  aria-pressed={!hasParticipated}
                  onClick={() => setHasParticipated(false)}
                >
                  Non, c'est la première fois
                </button>
              </div>
            </div>

            <form onSubmit={handleRequestCode} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <label htmlFor="bo-email" style={{ fontSize: 15, fontWeight: 600 }}>
                  Votre e-mail
                </label>
                <input
                  id="bo-email"
                  className="bo-inp"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="votre@email.fr"
                />
                <span className="bo-hint">
                  {hasParticipated
                    ? "Celui de votre dernière participation. Nous y envoyons un code pour retrouver votre fiche."
                    : "Nous y envoyons un code pour créer votre compte. Vous arrivez ensuite sur le formulaire."}
                </span>
              </div>

              {error && <div className="bo-alert-error" role="alert">{error}</div>}

              <button type="submit" className="bo-btn bo-btn-p" disabled={submitting}>
                {submitting ? "Envoi en cours…" : "Recevoir mon code"}
              </button>
            </form>

            <div
              style={{
                display: "flex",
                gap: 10,
                alignItems: "flex-start",
                padding: "12px 14px",
                borderRadius: 12,
                background: "#f3f5fb",
              }}
            >
              <Lock size={20} color="#33406a" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
              <span style={{ fontSize: 14, lineHeight: 1.4, color: "#33406a" }}>
                Pas de mot de passe. Un code reçu par e-mail suffit, et vous restez connecté·e sur ce téléphone.
              </span>
            </div>

            <button
              type="button"
              className="bo-link"
              style={{ alignSelf: "center" }}
              onClick={() => {
                setError(null);
                setRecOldEmail(email);
                setStep("recovery");
              }}
            >
              Je n'ai plus accès à cet e-mail
            </button>
          </main>
        )}

        {/* Écran 2 : V4-Code */}
        {step === "code" && (
          <main style={{ padding: "28px 20px", display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <h1 className="bo-h" style={{ margin: 0, fontSize: 28, fontWeight: 600 }}>
                Entrez votre code
              </h1>
              <span style={{ fontSize: 15, lineHeight: 1.45, color: "#3d4459" }}>
                Envoyé à <strong>{email.trim()}</strong>. Il est valable 15 minutes.
              </span>
            </div>

            {devCodeHint && (
              <div className="bo-alert-ok">
                Mode local sans clé Resend — code généré : <strong>{devCodeHint}</strong>
              </div>
            )}

            <div
              style={{ display: "flex", justifyContent: "space-between", gap: 6 }}
              role="group"
              aria-label="Code à 6 chiffres"
            >
              {digits.map((val, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    digitRefs.current[idx] = el;
                  }}
                  className="bo-digit"
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? "one-time-code" : "off"}
                  maxLength={6}
                  aria-label={`Chiffre ${idx + 1}`}
                  value={val}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                />
              ))}
            </div>

            {error && <div className="bo-alert-error" role="alert">{error}</div>}

            <button
              type="button"
              className="bo-btn bo-btn-p"
              disabled={submitting || digits.join("").length < 6}
              onClick={() => void handleVerifyCode()}
            >
              {submitting ? "Vérification…" : "Valider"}
            </button>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 14 }}>
              {cooldown > 0 ? (
                <span className="bo-hint">Renvoyer le code dans {cooldown} s</span>
              ) : (
                <button
                  type="button"
                  className="bo-link"
                  disabled={submitting}
                  onClick={() => void handleRequestCode()}
                >
                  Renvoyer le code
                </button>
              )}
              <button
                type="button"
                className="bo-link"
                onClick={() => {
                  setError(null);
                  setStep("email");
                }}
              >
                Changer d'e-mail
              </button>
            </div>

            <span className="bo-hint">
              Le code arrive en quelques secondes. Rien reçu ? Regardez dans les indésirables.
            </span>
          </main>
        )}

        {/* Micro-flux : Je n'ai plus accès à cet e-mail */}
        {step === "recovery" && (
          <main style={{ padding: "24px 20px", display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <h1 className="bo-h" style={{ margin: 0, fontSize: 26, fontWeight: 600 }}>
                Changer d'adresse e-mail
              </h1>
              <span style={{ fontSize: 15, lineHeight: 1.45, color: "#3d4459" }}>
                L'équipe du Collectif mettra votre fiche à jour et vous préviendra sur votre nouvelle adresse.
              </span>
            </div>

            {recSuccess ? (
              <div className="bo-alert-ok">
                Votre demande est transmise à l'équipe. Nous mettrons votre fiche à jour rapidement.
              </div>
            ) : (
              <form onSubmit={handleRecoverySubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div>
                  <label htmlFor="rec-name" style={{ display: "block", fontSize: 15, fontWeight: 600, marginBottom: 6 }}>
                    Votre nom d'artiste ou d'ensemble
                  </label>
                  <input
                    id="rec-name"
                    className="bo-inp"
                    required
                    value={recArtistName}
                    onChange={(e) => setRecArtistName(e.target.value)}
                    placeholder="Ex. : Claire Mahé"
                  />
                </div>
                <div>
                  <label htmlFor="rec-old" style={{ display: "block", fontSize: 15, fontWeight: 600, marginBottom: 6 }}>
                    Ancien e-mail (si vous vous en souvenez)
                  </label>
                  <input
                    id="rec-old"
                    className="bo-inp"
                    type="email"
                    value={recOldEmail}
                    onChange={(e) => setRecOldEmail(e.target.value)}
                    placeholder="ancien@email.fr"
                  />
                </div>
                <div>
                  <label htmlFor="rec-new" style={{ display: "block", fontSize: 15, fontWeight: 600, marginBottom: 6 }}>
                    Nouvel e-mail
                  </label>
                  <input
                    id="rec-new"
                    className="bo-inp"
                    type="email"
                    required
                    value={recNewEmail}
                    onChange={(e) => setRecNewEmail(e.target.value)}
                    placeholder="nouveau@email.fr"
                  />
                </div>
                <div>
                  <label htmlFor="rec-msg" style={{ display: "block", fontSize: 15, fontWeight: 600, marginBottom: 6 }}>
                    Une précision (facultatif)
                  </label>
                  <input
                    id="rec-msg"
                    className="bo-inp"
                    value={recMessage}
                    onChange={(e) => setRecMessage(e.target.value)}
                    placeholder="Année de dernière participation, lieu…"
                  />
                </div>

                {error && <div className="bo-alert-error" role="alert">{error}</div>}

                <button type="submit" className="bo-btn bo-btn-p" disabled={submitting}>
                  {submitting ? "Envoi en cours…" : "Envoyer la demande"}
                </button>
              </form>
            )}
          </main>
        )}

        {/* Écran L1.2 : V4-Retrouve (fiche retrouvée + choix multi-fiches) */}
        {step === "authenticated" && person && (
          <BoProfileFound
            person={person}
            profiles={profiles}
            applications={applications}
            edition={edition}
            submitting={submitting}
            onContinue={(target) => {
              setFormTarget(target);
              setStep("form");
            }}
            onLogout={() => void handleLogout()}
          />
        )}

        {/* Écran L2.5 : V4-Accueil (espace artiste retenu) */}
        {step === "home" && person && profiles.length > 0 && (
          <BoArtistHome
            person={person}
            profiles={profiles}
            initialProfileId={
              applications.find((a) => a.status === "retained")?.artist_profile_id || profiles[0].id
            }
            onOpenApplication={(pid) => {
              setFormTarget({ profileId: pid, initialStep: 2 });
              setStep("form");
            }}
            onLogout={() => void handleLogout()}
          />
        )}

        {/* Écran L1.3 : Formulaire de candidature en 3 étapes */}
        {step === "form" && person && formTarget && (
          <BoApplicationForm
            person={person}
            edition={edition}
            profileId={formTarget.profileId}
            initialStep={formTarget.initialStep}
            focusField={formTarget.focusField}
            onBackToProfiles={() => {
              setStep("authenticated");
              void fetchBoSession().then((res) => {
                if (res.authenticated) {
                  setProfiles(res.artistProfiles ?? []);
                  setApplications(res.applications ?? []);
                }
              });
            }}
            onSubmitted={(result) => {
              setSubmittedResult(result);
              setStep("submitted");
              void fetchBoSession().then((res) => {
                if (res.authenticated) {
                  setProfiles(res.artistProfiles ?? []);
                  setApplications(res.applications ?? []);
                }
              });
            }}
          />
        )}

        {/* Écran L1.4 : V4-Envoyee */}
        {step === "submitted" && submittedResult && (
          <BoApplicationSent
            application={submittedResult.application}
            edition={edition}
            onEdit={() => {
              setFormTarget({ profileId: submittedResult.profileId, initialStep: 2 });
              setStep("form");
            }}
            onBackToProfiles={() => setStep("authenticated")}
          />
        )}
      </div>
    </div>
  );
}
