// L1.2 — Fiche retrouvée (maquette V4-Retrouve).
// Affiche le choix de fiche si l'utilisateur en gère plusieurs, le résumé de ce qui est
// déjà rempli (avec liens « Modifier »), et ce qu'il reste à compléter pour 2027.

import React, { useMemo, useState } from "react";
import type {
  BoApplicationSummary,
  BoArtistProfileSummary,
  BoEditionPublic,
  BoPerson,
} from "../client/boClient";

export type ApplicationStartTarget = {
  /** null = créer une nouvelle fiche */
  profileId: string | null;
  /** Étape initiale du formulaire L1.3 (1 = contact/type, 2 = travail, 3 = disponibilités) */
  initialStep: 1 | 2 | 3;
  /** Champ éventuel à ouvrir en édition directe */
  focusField?: "contact" | "presentation" | "photo" | "links";
};

interface BoProfileFoundProps {
  person: BoPerson;
  profiles: BoArtistProfileSummary[];
  applications: BoApplicationSummary[];
  edition: BoEditionPublic | null;
  onContinue: (target: ApplicationStartTarget) => void;
  onLogout: () => void;
  submitting?: boolean;
}

function formatLinksSummary(profile: BoArtistProfileSummary): string {
  const parts: string[] = [];
  if (profile.website) parts.push("Site");
  if (profile.instagram) parts.push("Instagram");
  if (profile.facebook) parts.push("Facebook");
  return parts.length > 0 ? parts.join(", ") : "Aucun lien renseigné";
}

function getFirstName(person: BoPerson, selectedProfile: BoArtistProfileSummary | null): string {
  const source = person.full_name?.trim() || selectedProfile?.display_name?.trim() || "";
  if (!source) return "";
  return source.split(/\s+/)[0];
}

export function BoProfileFound({
  person,
  profiles,
  applications,
  edition,
  onContinue,
  onLogout,
  submitting = false,
}: BoProfileFoundProps) {
  const [selectedId, setSelectedId] = useState<string>(profiles[0]?.id ?? "");

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.id === selectedId) ?? profiles[0] ?? null,
    [profiles, selectedId]
  );

  const editionYear = edition?.year ?? 2027;

  const currentApplication = useMemo(() => {
    if (!selectedProfile) return null;
    return applications.find((a) => a.artist_profile_id === selectedProfile.id) ?? null;
  }, [applications, selectedProfile]);

  // Cas 1 : aucune fiche existante (nouveau participant)
  if (!selectedProfile) {
    return (
      <>
        <header className="bo-top">
          <span className="bo-h" style={{ fontSize: 18, fontWeight: 700 }}>
            1 Hall 1 Artiste
          </span>
          <span style={{ fontSize: 13, color: "#c9d0e6" }}>Connecté·e</span>
        </header>
        <main style={{ padding: "24px 20px", display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <h1 className="bo-h" style={{ margin: 0, fontSize: 26, fontWeight: 600 }}>
              Bienvenue dans l'édition {editionYear}
            </h1>
            <span style={{ fontSize: 15, lineHeight: 1.45, color: "#3d4459" }}>
              Votre compte <strong>{person.email}</strong> est prêt. Remplissez votre candidature en 3 étapes courtes.
            </span>
          </div>

          <div className="bo-list">
            <div className="bo-li" style={{ padding: "10px 14px", fontSize: 14 }}>
              <span style={{ color: "#b94a17", fontWeight: 700 }}>1.</span>
              <span>Type de proposition et coordonnées</span>
            </div>
            <div className="bo-li" style={{ padding: "10px 14px", fontSize: 14 }}>
              <span style={{ color: "#b94a17", fontWeight: 700 }}>2.</span>
              <span>Votre travail, photo et disposition</span>
            </div>
            <div className="bo-li" style={{ padding: "10px 14px", fontSize: 14 }}>
              <span style={{ color: "#b94a17", fontWeight: 700 }}>3.</span>
              <span>Vos jours de présence</span>
            </div>
          </div>

          <button
            type="button"
            className="bo-btn bo-btn-p"
            onClick={() => onContinue({ profileId: null, initialStep: 1 })}
          >
            Commencer ma candidature
          </button>

          <button
            type="button"
            className="bo-link"
            style={{ alignSelf: "center" }}
            disabled={submitting}
            onClick={onLogout}
          >
            Changer de compte
          </button>
        </main>
      </>
    );
  }

  const firstName = getFirstName(person, selectedProfile);
  const lastEdition =
    selectedProfile.past_editions.length > 0
      ? Math.max(...selectedProfile.past_editions)
      : null;

  const contactSummary = [person.full_name || selectedProfile.display_name, person.phone]
    .filter(Boolean)
    .join(" · ");

  const keptRows: Array<{
    label: string;
    value: string;
    filled: boolean;
    target: ApplicationStartTarget;
  }> = [
    {
      label: "Contact",
      value: contactSummary || person.email,
      filled: Boolean(contactSummary),
      target: { profileId: selectedProfile.id, initialStep: 1, focusField: "contact" },
    },
    {
      label: "Présentation",
      value: selectedProfile.presentation || "À rédiger",
      filled: Boolean(selectedProfile.presentation),
      target: { profileId: selectedProfile.id, initialStep: 2, focusField: "presentation" },
    },
    {
      label: "Photo",
      value: selectedProfile.photo_path
        ? lastEdition
          ? `Recadrée en ${lastEdition}`
          : "Enregistrée"
        : "À ajouter",
      filled: Boolean(selectedProfile.photo_path),
      target: { profileId: selectedProfile.id, initialStep: 2, focusField: "photo" },
    },
    {
      label: "Liens",
      value: formatLinksSummary(selectedProfile),
      filled: Boolean(selectedProfile.website || selectedProfile.instagram || selectedProfile.facebook),
      target: { profileId: selectedProfile.id, initialStep: 2, focusField: "links" },
    },
  ];

  const ctaLabel =
    currentApplication?.status === "submitted"
      ? "Voir ou modifier ma candidature"
      : currentApplication?.status === "draft"
      ? "Reprendre mon brouillon"
      : "Continuer ma candidature";

  return (
    <>
      <header className="bo-top">
        <span className="bo-h" style={{ fontSize: 18, fontWeight: 700 }}>
          {firstName ? `Bon retour, ${firstName}` : "Bon retour"}
        </span>
        <span style={{ fontSize: 13, color: "#c9d0e6" }}>Connecté·e</span>
      </header>

      <main style={{ padding: "20px 16px 24px", display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <h1 className="bo-h" style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>
            Nous avons retrouvé votre fiche
          </h1>
          <span style={{ fontSize: 15, color: "#3d4459" }}>
            {lastEdition
              ? `Dernière participation : ${lastEdition}.`
              : "Votre fiche artiste est prête pour cette édition."}
          </span>
        </div>

        {/* Sélecteur multi-fiches (affiché si plusieurs fiches, ou pour créer une nouvelle fiche) */}
        {profiles.length > 1 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span className="bo-k">Pour quelle fiche candidatez-vous ?</span>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }} role="radiogroup" aria-label="Choix de la fiche">
              {profiles.map((p) => {
                const isSelected = p.id === selectedProfile.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={isSelected ? "bo-chip on" : "bo-chip"}
                    onClick={() => setSelectedId(p.id)}
                  >
                    {p.display_name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Carte aperçu de la fiche sélectionnée */}
        <div className="bo-list" style={{ padding: 14, display: "flex", gap: 12, alignItems: "center" }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 8,
              background: "#d9cdb4",
              flexShrink: 0,
              overflow: "hidden",
            }}
          >
            {selectedProfile.photo_path ? (
              <img
                src={selectedProfile.photo_path}
                alt={selectedProfile.display_name}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : null}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flexGrow: 1 }}>
            <strong style={{ fontSize: 16 }}>{selectedProfile.display_name}</strong>
            <span style={{ fontSize: 14, color: "#4a5d94" }}>
              {selectedProfile.proposition_type}
              {selectedProfile.discipline ? ` · ${selectedProfile.discipline.toLowerCase()}` : ""}
            </span>
            {selectedProfile.presentation && (
              <span
                className="bo-hint"
                style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
              >
                {selectedProfile.presentation}
              </span>
            )}
          </div>
        </div>

        {/* Statut candidature 2027 si déjà commencée */}
        {currentApplication && (
          <div className="bo-alert-ok">
            {currentApplication.status === "submitted"
              ? `Candidature ${editionYear} envoyée.`
              : `Brouillon ${editionYear} enregistré.`}
          </div>
        )}

        {/* Déjà rempli · à vérifier */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span className="bo-k">Déjà rempli · à vérifier</span>
          <div className="bo-list">
            {keptRows.map((row) => (
              <div key={row.label} className="bo-li" style={{ padding: "9px 14px", fontSize: 14 }}>
                <span style={{ color: row.filled ? "#1e6b34" : "#b94a17", fontWeight: 700 }} aria-hidden="true">
                  {row.filled ? "✓" : "•"}
                </span>
                <span style={{ width: 92, color: "#5b6478", flexShrink: 0 }}>{row.label}</span>
                <span
                  style={{
                    flexGrow: 1,
                    minWidth: 0,
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {row.value}
                </span>
                <button
                  type="button"
                  className="bo-link"
                  style={{ padding: "4px 2px", minHeight: 36, fontSize: 13 }}
                  onClick={() => onContinue(row.target)}
                >
                  Modifier
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* À compléter pour 2027 */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span className="bo-k">À compléter pour {editionYear}</span>
          <div className="bo-list">
            <div className="bo-li" style={{ padding: "9px 14px", fontSize: 14 }}>
              <span style={{ color: "#b94a17", fontWeight: 700 }} aria-hidden="true">•</span>
              <span style={{ flexGrow: 1 }}>Jours de présence</span>
            </div>
            <div className="bo-li" style={{ padding: "9px 14px", fontSize: 14 }}>
              <span style={{ color: "#b94a17", fontWeight: 700 }} aria-hidden="true">•</span>
              <span style={{ flexGrow: 1 }}>Œuvres et disposition cette année</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="bo-btn bo-btn-p"
          onClick={() => onContinue({ profileId: selectedProfile.id, initialStep: 2 })}
        >
          {ctaLabel}
        </button>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <button
            type="button"
            className="bo-link"
            onClick={() => onContinue({ profileId: null, initialStep: 1 })}
          >
            + Créer une autre fiche
          </button>
          <button
            type="button"
            className="bo-link"
            disabled={submitting}
            onClick={onLogout}
          >
            Se déconnecter
          </button>
        </div>
      </main>
    </>
  );
}
