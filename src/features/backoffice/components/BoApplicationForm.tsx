// L1.3 — Formulaire de candidature en 3 étapes avec brouillon enregistré.
// Maquettes : V4-Candidature1, V4-Candidature2 (nouveaux & habitués), V4-Candidature3.

import React, { useEffect, useState } from "react";
import {
  fetchApplicationDetail,
  saveApplication,
  uploadArtistPhoto,
  type ApplicationSavePayload,
  type BoApplicationDetail,
  type BoArtistProfileSummary,
  type BoEditionPublic,
  type BoPerson,
} from "../client/boClient";
import { cropImageFileToSquareDataUrl } from "../utils/squareCrop";

export const PROPOSITION_TYPES = [
  "Exposition",
  "Concert / musique",
  "Danse",
  "Conte / lecture",
  "Atelier",
  "Jeu / parcours",
  "Visite guidée",
  "Autre",
] as const;

export const DISCIPLINES = [
  "Peinture",
  "Photographie",
  "Gravure",
  "Dessin / illustration",
  "Sculpture",
  "Céramique",
  "Textile",
  "Collage / techniques mixtes",
  "Chorale",
  "Musique acoustique",
  "Jazz / chansons",
  "Conte / lecture",
  "Danse",
  "Autre",
] as const;

export const DISPOSITIONS = [
  "Mural",
  "Suspendu",
  "Sur table",
  "Au sol",
  "Balcon / tenture",
  "Autre",
] as const;

const MAX_PRESENTATION = 1200;

interface BoApplicationFormProps {
  person: BoPerson;
  edition: BoEditionPublic | null;
  profileId: string | null;
  initialStep?: 1 | 2 | 3;
  focusField?: "contact" | "presentation" | "photo" | "links";
  onBackToProfiles: () => void;
  onSubmitted: (result: {
    profileId: string;
    application: BoApplicationDetail;
    displayName: string;
  }) => void;
}

export function BoApplicationForm({
  person,
  edition,
  profileId: initialProfileId,
  initialStep = 1,
  focusField,
  onBackToProfiles,
  onSubmitted,
}: BoApplicationFormProps) {
  const [step, setStep] = useState<1 | 2 | 3>(initialStep);
  const [loading, setLoading] = useState<boolean>(Boolean(initialProfileId));
  const [saving, setSaving] = useState<boolean>(false);
  const [uploadingPhoto, setUploadingPhoto] = useState<boolean>(false);
  const [draftStatus, setDraftStatus] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  // Identifiant de fiche (peut être créé au premier enregistrement si nouveau)
  const [profileId, setProfileId] = useState<string | null>(initialProfileId);
  const [isReturningProfile, setIsReturningProfile] = useState<boolean>(false);
  const [lastEditionYear, setLastEditionYear] = useState<number | null>(null);

  // Étape 1
  const [propositionType, setPropositionType] = useState<string>("Exposition");
  const [displayName, setDisplayName] = useState<string>("");
  const [contactName, setContactName] = useState<string>(person.full_name || "");
  const [contactEmail, setContactEmail] = useState<string>(person.email || "");
  const [contactPhone, setContactPhone] = useState<string>(person.phone || "");
  const [dataInfoOpen, setDataInfoOpen] = useState<boolean>(false);

  // Étape 2
  const [discipline, setDiscipline] = useState<string>("Peinture");
  const [presentation, setPresentation] = useState<string>("");
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [photoCredit, setPhotoCredit] = useState<string>("");
  const [website, setWebsite] = useState<string>("");
  const [instagram, setInstagram] = useState<string>("");
  const [facebook, setFacebook] = useState<string>("");
  const [artworkFormat, setArtworkFormat] = useState<string>("");
  const [artworkCount, setArtworkCount] = useState<number>(8);
  const [dispositions, setDispositions] = useState<string[]>([]);
  const [desiredNeighbor, setDesiredNeighbor] = useState<string>("");
  const [formatInfoOpen, setFormatInfoOpen] = useState<boolean>(false);

  // Sections dépliables en mode « habitué » (V4-Candidature2)
  const [openKept, setOpenKept] = useState<Record<string, boolean>>({
    discipline: false,
    presentation: focusField === "presentation",
    photo: focusField === "photo",
    links: focusField === "links",
  });

  // Étape 3
  const [daysMode, setDaysMode] = useState<"sat" | "sun" | "both">("both");
  const [nightStorageNeeded, setNightStorageNeeded] = useState<boolean>(false);
  const [nightStorageDetails, setNightStorageDetails] = useState<string>("");
  const [scheduleConstraints, setScheduleConstraints] = useState<string>("");
  const [messageToOrga, setMessageToOrga] = useState<string>("");

  // Chargement initial de la fiche + candidature existante
  useEffect(() => {
    if (!initialProfileId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchApplicationDetail(initialProfileId)
      .then(({ profile, application }) => {
        if (cancelled) return;
        if (profile) {
          hydrateFromProfile(profile);
        }
        if (application) {
          hydrateFromApplication(application);
          setDraftStatus(application.status === "submitted" ? "Candidature envoyée" : "Brouillon enregistré");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Impossible de charger votre fiche.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialProfileId]);

  function hydrateFromProfile(p: BoArtistProfileSummary) {
    setProfileId(p.id);
    setDisplayName(p.display_name || "");
    setPropositionType(p.proposition_type || "Exposition");
    setDiscipline(p.discipline || "Peinture");
    setPresentation(p.presentation || "");
    setPhotoPath(p.photo_path || null);
    setPhotoCredit(p.photo_credit || "");
    setWebsite(p.website || "");
    setInstagram(p.instagram || "");
    setFacebook(p.facebook || "");
    const hasHistory = p.past_editions.length > 0;
    setIsReturningProfile(hasHistory);
    setLastEditionYear(hasHistory ? Math.max(...p.past_editions) : null);
  }

  function hydrateFromApplication(app: BoApplicationDetail) {
    if (app.contact_name) setContactName(app.contact_name);
    if (app.contact_email) setContactEmail(app.contact_email);
    if (app.contact_phone) setContactPhone(app.contact_phone);
    if (app.proposition_type) setPropositionType(app.proposition_type);
    if (app.discipline) setDiscipline(app.discipline);
    setArtworkFormat(app.artwork_format || "");
    if (app.artwork_count !== null) setArtworkCount(app.artwork_count);
    setDispositions(app.dispositions || []);
    setDesiredNeighbor(app.desired_neighbor || "");
    setDaysMode(app.days_mode || "both");
    setNightStorageNeeded(Boolean(app.night_storage_needed));
    setNightStorageDetails(app.night_storage_details || "");
    setScheduleConstraints(app.schedule_constraints || "");
    setMessageToOrga(app.message_to_orga || "");
  }

  function buildPayload(mode: "draft" | "submit"): ApplicationSavePayload {
    return {
      mode,
      profileId,
      propositionType,
      displayName,
      contactName,
      contactEmail,
      contactPhone,
      discipline,
      presentation,
      photoPath,
      photoCredit,
      website,
      instagram,
      facebook,
      artworkFormat,
      artworkCount,
      dispositions,
      desiredNeighbor,
      daysMode,
      nightStorageNeeded,
      nightStorageDetails,
      scheduleConstraints,
      messageToOrga,
    };
  }

  async function persist(mode: "draft" | "submit"): Promise<BoApplicationDetail | null> {
    setError(null);
    setSaving(true);
    setDraftStatus("Enregistrement…");
    try {
      const res = await saveApplication(buildPayload(mode));
      setProfileId(res.profileId);
      setDraftStatus(mode === "submit" ? "Candidature envoyée" : "Brouillon enregistré");
      return res.application;
    } catch (err) {
      setDraftStatus("");
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer.");
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function handleNextStep(next: 2 | 3) {
    if (step === 1) {
      if (!displayName.trim() || !contactName.trim() || !contactEmail.trim() || !contactPhone.trim()) {
        setError("Complétez tous les champs obligatoires avant de continuer.");
        return;
      }
    }
    const saved = await persist("draft");
    if (saved) {
      setStep(next);
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  async function handleSubmitFinal(e: React.FormEvent) {
    e.preventDefault();
    const saved = await persist("submit");
    if (saved) {
      onSubmitted({
        profileId: saved.artist_profile_id,
        application: saved,
        displayName: displayName || contactName,
      });
    }
  }

  async function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingPhoto(true);
    try {
      const dataUrl = await cropImageFileToSquareDataUrl(file);
      const res = await uploadArtistPhoto(dataUrl);
      setPhotoPath(res.photoPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de traiter la photo.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  function toggleDisposition(label: string) {
    setDispositions((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  }

  const editionYear = edition?.year ?? 2027;

  return (
    <>
      {/* En-tête V4 avec filet orange */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "14px 20px",
          background: "#1a2138",
          color: "#ffffff",
          borderBottom: "4px solid #ff7a45",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span className="bo-h" style={{ fontSize: 18, fontWeight: 700 }}>
            1 Hall 1 Artiste
          </span>
          <span style={{ fontSize: 13, color: "#c9d0e6" }}>
            Candidature {editionYear} · {propositionType}
          </span>
        </div>
        <span style={{ fontSize: 13, color: "#c9d0e6" }}>{draftStatus}</span>
      </header>

      {/* Barre de progression 3 étapes */}
      <div style={{ padding: "20px 20px 0", display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", gap: 6 }} aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              style={{
                flexGrow: 1,
                height: 6,
                borderRadius: 3,
                background: n <= step ? "#ff7a45" : "#e4dfd0",
              }}
            />
          ))}
        </div>
        <div className="bo-hint">Étape {step} sur 3</div>
        <h1 className="bo-h" style={{ margin: 0, fontSize: 28, fontWeight: 600 }}>
          {step === 1 && "Qui êtes-vous ?"}
          {step === 2 && "Votre travail"}
          {step === 3 && "Vos disponibilités"}
        </h1>
      </div>

      {loading ? (
        <main style={{ padding: "32px 20px" }}>
          <span className="bo-hint">Chargement de votre fiche…</span>
        </main>
      ) : (
        <form
          onSubmit={handleSubmitFinal}
          style={{ padding: 20, display: "flex", flexDirection: "column", gap: 22 }}
        >
          {/* ============================================================== */}
          {/* ÉTAPE 1 : V4-Candidature1                                       */}
          {/* ============================================================== */}
          {step === 1 && (
            <>
              <div>
                <label className="bo-lbl" htmlFor="bo-type">
                  Type de proposition <span style={{ color: "#b94a17" }}>*</span>
                </label>
                <select
                  id="bo-type"
                  className="bo-inp"
                  value={propositionType}
                  onChange={(e) => setPropositionType(e.target.value)}
                >
                  {PROPOSITION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="bo-lbl" htmlFor="bo-display-name">
                  Nom affiché dans le programme <span style={{ color: "#b94a17" }}>*</span>
                </label>
                <input
                  id="bo-display-name"
                  className="bo-inp"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Votre nom d'artiste ou de groupe"
                />
              </div>

              <div>
                <label className="bo-lbl" htmlFor="bo-contact-name">
                  Personne à contacter <span style={{ color: "#b94a17" }}>*</span>
                </label>
                <input
                  id="bo-contact-name"
                  className="bo-inp"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                />
              </div>

              <div>
                <label className="bo-lbl" htmlFor="bo-contact-email">
                  E-mail <span style={{ color: "#b94a17" }}>*</span>
                </label>
                <input
                  id="bo-contact-email"
                  className="bo-inp"
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                />
              </div>

              <div>
                <label className="bo-lbl" htmlFor="bo-contact-phone">
                  Téléphone <span style={{ color: "#b94a17" }}>*</span>
                </label>
                <input
                  id="bo-contact-phone"
                  className="bo-inp"
                  type="tel"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="06 12 34 56 78"
                />
              </div>

              {/* Info données repliée (« i ») */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  paddingTop: 14,
                  borderTop: "1px solid #e4dfd0",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                  <span style={{ fontSize: 14, color: "#5b6478" }}>Vos données et leur conservation</span>
                  <button
                    type="button"
                    className="bo-info-btn"
                    aria-label="Vos données et leur conservation"
                    aria-expanded={dataInfoOpen}
                    onClick={() => setDataInfoOpen((v) => !v)}
                  >
                    i
                  </button>
                </div>
                {dataInfoOpen && (
                  <div className="bo-hint" style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 14 }}>
                    <span>
                      Vos coordonnées et votre candidature servent uniquement à organiser votre participation (lieu,
                      matériel, rappels). Seule l'équipe du Collectif les voit.
                    </span>
                    <span>
                      Votre fiche d'artiste (nom, présentation, photo, participations) est conservée dans l'historique de
                      l'association, pour vous retrouver d'une année sur l'autre. Vous pouvez demander son effacement à
                      tout moment depuis votre espace.
                    </span>
                  </div>
                )}
              </div>

              {error && <div className="bo-alert-error" role="alert">{error}</div>}

              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <button
                  type="button"
                  className="bo-btn bo-btn-p"
                  disabled={saving}
                  onClick={() => void handleNextStep(2)}
                >
                  Suivant : votre travail
                </button>
                <button
                  type="button"
                  className="bo-btn bo-btn-s"
                  disabled={saving}
                  onClick={() => void persist("draft")}
                >
                  Enregistrer le brouillon
                </button>
                <button
                  type="button"
                  className="bo-link"
                  style={{ alignSelf: "center" }}
                  onClick={onBackToProfiles}
                >
                  Retour à mes fiches
                </button>
              </div>
            </>
          )}

          {/* ============================================================== */}
          {/* ÉTAPE 2 : V4-Candidature2 (habitués & nouveaux)                */}
          {/* ============================================================== */}
          {step === 2 && (
            <>
              {isReturningProfile ? (
                /* Variante habitués : 1 ligne par élément repris avec « Modifier » */
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span className="bo-k">Repris de {lastEditionYear ?? "l'an dernier"}</span>
                  <div className="bo-list">
                    {/* Discipline */}
                    <div className="bo-li" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <div style={{ flexGrow: 1, minWidth: 0 }}>
                          <div className="bo-hint">Discipline</div>
                          <div style={{ fontSize: 15, fontWeight: 600 }}>{discipline || "À préciser"}</div>
                        </div>
                        <button
                          type="button"
                          className="bo-link"
                          style={{ padding: "4px 0", minHeight: 36 }}
                          onClick={() => setOpenKept((s) => ({ ...s, discipline: !s.discipline }))}
                        >
                          {openKept.discipline ? "Fermer" : "Modifier"}
                        </button>
                      </div>
                      {openKept.discipline && (
                        <select
                          aria-label="Discipline"
                          className="bo-inp"
                          value={discipline}
                          onChange={(e) => setDiscipline(e.target.value)}
                        >
                          {DISCIPLINES.map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                      )}
                    </div>

                    {/* Présentation */}
                    <div className="bo-li" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <div style={{ flexGrow: 1, minWidth: 0 }}>
                          <div className="bo-hint">Présentation</div>
                          <div
                            style={{
                              fontSize: 15,
                              fontWeight: 600,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {presentation || "À rédiger"}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="bo-link"
                          style={{ padding: "4px 0", minHeight: 36 }}
                          onClick={() => setOpenKept((s) => ({ ...s, presentation: !s.presentation }))}
                        >
                          {openKept.presentation ? "Fermer" : "Modifier"}
                        </button>
                      </div>
                      {openKept.presentation && (
                        <div>
                          <textarea
                            className="bo-ta"
                            rows={4}
                            maxLength={MAX_PRESENTATION}
                            aria-label="Présentation pour le programme"
                            value={presentation}
                            onChange={(e) => setPresentation(e.target.value)}
                          />
                          <div className="bo-hint" style={{ textAlign: "right", marginTop: 4 }}>
                            {presentation.length} / {MAX_PRESENTATION}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Photo */}
                    <div className="bo-li" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <div
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 6,
                            background: "#d9cdb4",
                            flexShrink: 0,
                            overflow: "hidden",
                          }}
                        >
                          {photoPath && (
                            <img src={photoPath} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                          )}
                        </div>
                        <div style={{ flexGrow: 1, minWidth: 0 }}>
                          <div className="bo-hint">Photo du programme</div>
                          <div style={{ fontSize: 15, fontWeight: 600 }}>
                            {photoPath ? "Enregistrée (format carré)" : "Aucune photo"}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="bo-link"
                          style={{ padding: "4px 0", minHeight: 36 }}
                          onClick={() => setOpenKept((s) => ({ ...s, photo: !s.photo }))}
                        >
                          {openKept.photo ? "Fermer" : "Modifier"}
                        </button>
                      </div>
                      {openKept.photo && (
                        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                          <input type="file" accept="image/*" onChange={handlePhotoSelect} disabled={uploadingPhoto} />
                          {uploadingPhoto && <span className="bo-hint">Recadrage carré et envoi…</span>}
                          <input
                            className="bo-inp"
                            placeholder="Crédit photo (facultatif)"
                            value={photoCredit}
                            onChange={(e) => setPhotoCredit(e.target.value)}
                          />
                        </div>
                      )}
                    </div>

                    {/* Liens et réseaux */}
                    <div className="bo-li" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <div style={{ flexGrow: 1, minWidth: 0 }}>
                          <div className="bo-hint">Liens et réseaux</div>
                          <div
                            style={{
                              fontSize: 15,
                              fontWeight: 600,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {[website, instagram, facebook].filter(Boolean).join(" · ") || "Aucun lien"}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="bo-link"
                          style={{ padding: "4px 0", minHeight: 36 }}
                          onClick={() => setOpenKept((s) => ({ ...s, links: !s.links }))}
                        >
                          {openKept.links ? "Fermer" : "Modifier"}
                        </button>
                      </div>
                      {openKept.links && (
                        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                          <input
                            className="bo-inp"
                            placeholder="Site web (https://…)"
                            value={website}
                            onChange={(e) => setWebsite(e.target.value)}
                          />
                          <input
                            className="bo-inp"
                            placeholder="Instagram (@votre.compte)"
                            value={instagram}
                            onChange={(e) => setInstagram(e.target.value)}
                          />
                          <input
                            className="bo-inp"
                            placeholder="Facebook (lien ou nom)"
                            value={facebook}
                            onChange={(e) => setFacebook(e.target.value)}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                /* Variante nouveaux : tous les champs ouverts directement */
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div>
                    <label className="bo-lbl" htmlFor="bo-disc">
                      Discipline <span style={{ color: "#b94a17" }}>*</span>
                    </label>
                    <select
                      id="bo-disc"
                      className="bo-inp"
                      value={discipline}
                      onChange={(e) => setDiscipline(e.target.value)}
                    >
                      {DISCIPLINES.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
                      <label className="bo-lbl" htmlFor="bo-bio" style={{ margin: 0 }}>
                        Présentation pour le programme <span style={{ color: "#b94a17" }}>*</span>
                      </label>
                      <span className="bo-hint">{presentation.length} / {MAX_PRESENTATION}</span>
                    </div>
                    <textarea
                      id="bo-bio"
                      className="bo-ta"
                      rows={4}
                      maxLength={MAX_PRESENTATION}
                      value={presentation}
                      onChange={(e) => setPresentation(e.target.value)}
                      placeholder="Deux ou trois phrases qui présentent votre démarche aux visiteurs."
                    />
                  </div>

                  <div>
                    <span className="bo-lbl">Photo pour le programme</span>
                    <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                      <div
                        style={{
                          width: 80,
                          height: 80,
                          borderRadius: 10,
                          background: "#d9cdb4",
                          flexShrink: 0,
                          overflow: "hidden",
                        }}
                      >
                        {photoPath && (
                          <img
                            src={photoPath}
                            alt="Aperçu programme"
                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                          />
                        )}
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
                        <input
                          type="file"
                          accept="image/*"
                          aria-label="Choisir une photo"
                          onChange={handlePhotoSelect}
                          disabled={uploadingPhoto}
                        />
                        <span className="bo-hint">
                          {uploadingPhoto ? "Recadrage carré et envoi…" : "Recadrée automatiquement en carré."}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="bo-lbl" htmlFor="bo-credit">Crédit photo (facultatif)</label>
                    <input
                      id="bo-credit"
                      className="bo-inp"
                      value={photoCredit}
                      onChange={(e) => setPhotoCredit(e.target.value)}
                      placeholder="Nom du photographe"
                    />
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <span className="bo-lbl" style={{ margin: 0 }}>Liens et réseaux (facultatif)</span>
                    <input
                      className="bo-inp"
                      placeholder="Site web (https://…)"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                    />
                    <input
                      className="bo-inp"
                      placeholder="Instagram (@votre.compte)"
                      value={instagram}
                      onChange={(e) => setInstagram(e.target.value)}
                    />
                    <input
                      className="bo-inp"
                      placeholder="Facebook"
                      value={facebook}
                      onChange={(e) => setFacebook(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {/* Bloc commun : Pour 2027 */}
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <span className="bo-k">Pour {editionYear}</span>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                      <label className="bo-lbl" htmlFor="bo-format" style={{ margin: 0 }}>
                        Format des œuvres
                      </label>
                      <button
                        type="button"
                        className="bo-info-btn"
                        style={{ width: 26, height: 26, minWidth: 26, fontSize: 12 }}
                        aria-label="Aide sur les formats"
                        aria-expanded={formatInfoOpen}
                        onClick={() => setFormatInfoOpen((v) => !v)}
                      >
                        i
                      </button>
                    </div>
                    <input
                      id="bo-format"
                      className="bo-inp"
                      value={artworkFormat}
                      onChange={(e) => setArtworkFormat(e.target.value)}
                      placeholder="Ex. 40×50 cm"
                    />
                  </div>

                  <div>
                    <span className="bo-lbl">Nombre d'œuvres</span>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        border: "1px solid #d6d2c4",
                        borderRadius: 10,
                        background: "#ffffff",
                        overflow: "hidden",
                        height: 50,
                      }}
                    >
                      <button
                        type="button"
                        className="bo-stp"
                        aria-label="Retirer une œuvre"
                        onClick={() => setArtworkCount((n) => Math.max(0, n - 1))}
                      >
                        −
                      </button>
                      <span style={{ fontSize: 17, fontWeight: 600 }}>{artworkCount}</span>
                      <button
                        type="button"
                        className="bo-stp"
                        aria-label="Ajouter une œuvre"
                        onClick={() => setArtworkCount((n) => Math.min(200, n + 1))}
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                {formatInfoOpen && (
                  <div className="bo-hint">
                    Indiquez les dimensions approximatives de vos plus grandes pièces : cela aide l'équipe à choisir un
                    hall adapté.
                  </div>
                )}

                <div>
                  <span className="bo-lbl">
                    Type de disposition {propositionType === "Exposition" && <span style={{ color: "#b94a17" }}>*</span>}
                  </span>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {DISPOSITIONS.map((label) => {
                      const active = dispositions.includes(label);
                      return (
                        <button
                          key={label}
                          type="button"
                          className={active ? "bo-chip on" : "bo-chip"}
                          aria-pressed={active}
                          onClick={() => toggleDisposition(label)}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="bo-lbl" htmlFor="bo-neighbor">
                    Près de quelqu'un ?
                  </label>
                  <input
                    id="bo-neighbor"
                    className="bo-inp"
                    value={desiredNeighbor}
                    onChange={(e) => setDesiredNeighbor(e.target.value)}
                    placeholder="Nom d'un autre artiste"
                  />
                </div>
              </div>

              {error && <div className="bo-alert-error" role="alert">{error}</div>}

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  className="bo-btn bo-btn-s"
                  style={{ flexGrow: 1 }}
                  onClick={() => {
                    setError(null);
                    setStep(1);
                  }}
                >
                  Retour
                </button>
                <button
                  type="button"
                  className="bo-btn bo-btn-p"
                  style={{ flexGrow: 2 }}
                  disabled={saving || uploadingPhoto}
                  onClick={() => void handleNextStep(3)}
                >
                  Suivant
                </button>
              </div>
              <span className="bo-hint" style={{ textAlign: "center" }}>
                Rien n'est envoyé tant que vous n'avez pas validé l'étape 3.
              </span>
            </>
          )}

          {/* ============================================================== */}
          {/* ÉTAPE 3 : V4-Candidature3                                       */}
          {/* ============================================================== */}
          {step === 3 && (
            <>
              <div>
                <span className="bo-lbl">
                  Jours de présence <span style={{ color: "#b94a17" }}>*</span>
                </span>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {(
                    [
                      ["sat", "Samedi"],
                      ["sun", "Dimanche"],
                      ["both", "Les deux jours"],
                    ] as const
                  ).map(([code, label]) => (
                    <button
                      key={code}
                      type="button"
                      className={daysMode === code ? "bo-chip on" : "bo-chip"}
                      aria-pressed={daysMode === code}
                      onClick={() => setDaysMode(code)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {daysMode === "both" && (
                <div className="bo-warn-box">
                  <div style={{ fontSize: 15, lineHeight: 1.45 }}>
                    La nuit de samedi à dimanche, les œuvres <strong>ne sont pas surveillées</strong>.
                  </div>
                  <span style={{ fontSize: 15, fontWeight: 600 }}>Le samedi soir, vous…</span>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
                    <button
                      type="button"
                      className={!nightStorageNeeded ? "bo-chip on" : "bo-chip"}
                      aria-pressed={!nightStorageNeeded}
                      onClick={() => setNightStorageNeeded(false)}
                    >
                      Démontez et remportez
                    </button>
                    <button
                      type="button"
                      className={nightStorageNeeded ? "bo-chip on" : "bo-chip"}
                      aria-pressed={nightStorageNeeded}
                      onClick={() => setNightStorageNeeded(true)}
                    >
                      Avez besoin d'un stockage
                    </button>
                  </div>
                  {nightStorageNeeded && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <label className="bo-lbl" htmlFor="bo-storage-details" style={{ margin: 0, color: "#5a3200" }}>
                        Quoi, et quelle taille environ ?
                      </label>
                      <input
                        id="bo-storage-details"
                        className="bo-inp"
                        value={nightStorageDetails}
                        onChange={(e) => setNightStorageDetails(e.target.value)}
                        placeholder="Ex. : 10 toiles emballées, la plus grande 100 × 80 cm"
                      />
                      <span className="bo-hint" style={{ color: "#6b4a1e" }}>
                        L'orga vous propose une solution chez un voisin.
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="bo-lbl" htmlFor="bo-constraints">
                  Contraintes horaires
                </label>
                <input
                  id="bo-constraints"
                  className="bo-inp"
                  value={scheduleConstraints}
                  onChange={(e) => setScheduleConstraints(e.target.value)}
                  placeholder="Ex. : arrivée à partir de 10 h le samedi"
                />
              </div>

              <div>
                <label className="bo-lbl" htmlFor="bo-msg-orga">
                  Un mot pour l'organisation
                </label>
                <input
                  id="bo-msg-orga"
                  className="bo-inp"
                  value={messageToOrga}
                  onChange={(e) => setMessageToOrga(e.target.value)}
                  placeholder="Une question, une précision…"
                />
              </div>

              {error && <div className="bo-alert-error" role="alert">{error}</div>}

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  className="bo-btn bo-btn-s"
                  style={{ flexGrow: 1 }}
                  onClick={() => {
                    setError(null);
                    setStep(2);
                  }}
                >
                  Retour
                </button>
                <button
                  type="submit"
                  className="bo-btn bo-btn-p"
                  style={{ flexGrow: 2 }}
                  disabled={saving}
                >
                  {saving ? "Envoi…" : "Envoyer"}
                </button>
              </div>
            </>
          )}
        </form>
      )}
    </>
  );
}
