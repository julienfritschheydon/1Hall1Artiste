// L2.5 — Accueil artiste (maquette V4-Accueil).
// Une seule tâche mise en avant à la fois, bloc « Ce qui est convenu », déroulé personnel,
// et navigation 3 onglets (Accueil, Mon lieu, Jour J).

import React, { useEffect, useState } from "react";
import { Home, MapPin, Package } from "lucide-react";
import {
  fetchArtistHome,
  type BoArtistHomeResponse,
  type BoArtistProfileSummary,
  type BoPerson,
} from "../client/boClient";
import { BoArtistConcertSlot } from "./BoArtistConcertSlot";
import { BoArtistEquipment } from "./BoArtistEquipment";
import { BoArtistJourJ } from "./BoArtistJourJ";
import { BoArtistMessages } from "./BoArtistMessages";
import { BoArtistPrep } from "./BoArtistPrep";
import { BoArtistVenue } from "./BoArtistVenue";
import { BoInstallApp } from "./BoInstallApp";

export type ArtistTab = "accueil" | "lieu" | "jourj";

interface BoArtistHomeProps {
  person: BoPerson;
  profiles: BoArtistProfileSummary[];
  initialProfileId: string;
  onOpenApplication: (profileId: string) => void;
  onOpenOrga?: () => void;
  onLogout: () => void;
}

function formatDueDate(iso: string | null): string {
  if (!iso) return "";
  try {
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return "";
    return (
      "avant le " +
      dt.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        timeZone: "Europe/Paris",
      })
    );
  } catch {
    return "";
  }
}

export function BoArtistHome({
  person,
  profiles,
  initialProfileId,
  onOpenApplication,
  onOpenOrga,
  onLogout,
}: BoArtistHomeProps) {
  const [profileId, setProfileId] = useState<string>(initialProfileId);
  const [activeTab, setActiveTab] = useState<ArtistTab>("accueil");
  const [jourjView, setJourjView] = useState<"jourj" | "equipment" | "prep">("jourj");
  const [messagesOpen, setMessagesOpen] = useState<boolean>(false);
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [dismissInstall, setDismissInstall] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<BoArtistHomeResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchArtistHome(profileId)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Impossible de charger votre espace.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  if (data?.shouldPromptInstall && !dismissInstall) {
    return (
      <BoInstallApp
        edition={data.edition}
        onContinueToSpace={() => setDismissInstall(true)}
      />
    );
  }

  const activeProfile = profiles.find((p) => p.id === profileId) ?? profiles[0];
  const firstName =
    (person.full_name || activeProfile?.display_name || "").trim().split(/\s+/)[0] || "";
  const editionYear = data?.edition?.year ?? 2027;
  const isOrga = person.roles.includes("orga");

  return (
    <>
      {/* En-tête marine + sélecteur de fiche / rôle */}
      <header className="bo-top" style={{ position: "relative" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span className="bo-h" style={{ fontSize: 18, fontWeight: 700 }}>
            {firstName ? `Bonjour ${firstName}` : "Mon espace"}
          </span>
          <span style={{ fontSize: 12, color: "#c9d0e6" }}>
            Édition {editionYear} · 19 et 20 septembre
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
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
          {activeProfile?.display_name || "Compte"} ▾
        </button>

        {menuOpen && (
          <div
            className="bo-list"
            style={{
              position: "absolute",
              top: 56,
              right: 14,
              minWidth: 220,
              zIndex: 40,
              color: "#1a2138",
              boxShadow: "0 8px 24px rgba(26,33,56,0.18)",
            }}
          >
            {profiles.map((p) => (
              <button
                key={p.id}
                type="button"
                className="bo-li"
                style={{
                  width: "100%",
                  border: 0,
                  background: p.id === profileId ? "#f3f5fb" : "#ffffff",
                  fontWeight: p.id === profileId ? 700 : 500,
                  cursor: "pointer",
                  textAlign: "left",
                }}
                onClick={() => {
                  setProfileId(p.id);
                  setMenuOpen(false);
                }}
              >
                {p.display_name}
              </button>
            ))}
            <button
              type="button"
              className="bo-li"
              style={{ width: "100%", border: 0, background: "#ffffff", cursor: "pointer", textAlign: "left" }}
              onClick={() => {
                setMenuOpen(false);
                onOpenApplication(profileId);
              }}
            >
              Ma candidature {editionYear}
            </button>
            {isOrga && onOpenOrga && (
              <button
                type="button"
                className="bo-li"
                style={{
                  width: "100%",
                  border: 0,
                  background: "#ffffff",
                  color: "#4a5d94",
                  fontWeight: 600,
                  cursor: "pointer",
                  textAlign: "left",
                }}
                onClick={() => {
                  setMenuOpen(false);
                  onOpenOrga();
                }}
              >
                Passer en espace Orga
              </button>
            )}
            <button
              type="button"
              className="bo-li"
              style={{
                width: "100%",
                border: 0,
                background: "#ffffff",
                color: "#b94a17",
                cursor: "pointer",
                textAlign: "left",
              }}
              onClick={() => {
                setMenuOpen(false);
                onLogout();
              }}
            >
              Se déconnecter
            </button>
          </div>
        )}
      </header>

      <main style={{ padding: "16px 16px 90px", display: "flex", flexDirection: "column", gap: 16 }}>
        {loading && <span className="bo-hint">Chargement de votre espace…</span>}
        {error && <div className="bo-alert-error" role="alert">{error}</div>}

        {!loading && data && messagesOpen && (
          <BoArtistMessages
            profileId={profileId}
            contextScreen={activeTab}
            onBack={() => setMessagesOpen(false)}
          />
        )}

        {!loading && data && !messagesOpen && activeTab === "accueil" && (
          <>
            {/* Une seule tâche mise en avant à la fois */}
            {data.currentTask ? (
              <section
                aria-label="Tâche du moment"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  padding: 16,
                  borderRadius: 16,
                  background: "#ffffff",
                  border: "2px solid #ff7a45",
                }}
              >
                <span className="bo-k" style={{ color: "#b94a17" }}>
                  À faire{data.currentTask.dueAt ? ` · ${formatDueDate(data.currentTask.dueAt)}` : ""}
                </span>
                <strong className="bo-h" style={{ fontSize: 21, fontWeight: 600 }}>
                  {data.currentTask.title}
                </strong>
                {data.currentTask.description && (
                  <span style={{ fontSize: 15, lineHeight: 1.4, color: "#3d4459" }}>
                    {data.currentTask.description}
                  </span>
                )}
                {typeof data.currentTask.progressTotal === "number" && data.currentTask.progressTotal > 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div
                      style={{
                        flexGrow: 1,
                        height: 6,
                        borderRadius: 3,
                        background: "#efe9da",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.round(
                            ((data.currentTask.progressDone || 0) / data.currentTask.progressTotal) * 100
                          )}%`,
                          height: 6,
                          borderRadius: 3,
                          background: "#1e6b34",
                        }}
                      />
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700 }}>
                      {data.currentTask.progressDone || 0} / {data.currentTask.progressTotal}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  className="bo-btn bo-btn-p"
                  onClick={() => {
                    if (data.currentTask?.code === "confirm_venue" || data.currentTask?.code === "choose_concert_slot") {
                      setActiveTab("lieu");
                    } else if (data.currentTask?.code === "prep_j30" || data.currentTask?.code === "recap_j7") {
                      setJourjView("prep");
                      setActiveTab("jourj");
                    } else if (data.currentTask?.code === "request_equipment") {
                      setJourjView("equipment");
                      setActiveTab("jourj");
                    } else if (
                      data.currentTask?.code === "pickup_equipment" ||
                      data.currentTask?.code === "return_equipment" ||
                      data.currentTask?.code === "equipment_granted"
                    ) {
                      setJourjView("jourj");
                      setActiveTab("jourj");
                    } else {
                      onOpenApplication(profileId);
                    }
                  }}
                >
                  Continuer
                </button>
              </section>
            ) : (
              <section className="bo-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="bo-k">À jour</span>
                <strong className="bo-h" style={{ fontSize: 20 }}>
                  Rien à faire pour le moment
                </strong>
                <span className="bo-hint">
                  Nous vous préviendrons dès la prochaine étape du déroulé.
                </span>
              </section>
            )}

            {/* Entrée messagerie unifiée (L6.1) */}
            <button
              type="button"
              className="bo-list"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "12px 14px",
                textAlign: "left",
                color: "#1a2138",
                cursor: "pointer",
              }}
              onClick={() => setMessagesOpen(true)}
            >
              <span
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  background: "#efe7fb",
                  color: "#5b3b9a",
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                ?
              </span>
              <span style={{ flexGrow: 1, fontSize: 15, fontWeight: 600 }}>
                Une question ? Écrivez à l'équipe
              </span>
              <span style={{ color: "#9aa1b5", fontSize: 20 }} aria-hidden="true">›</span>
            </button>

            {/* Ce qui est convenu */}
            <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span className="bo-k">Ce qui est convenu</span>
              <div className="bo-list">
                {(
                  [
                    ["Lieu", data.agreed.venue],
                    ["Avec", data.agreed.neighbors],
                    ["Jours", data.agreed.days],
                    ["Matériel", data.agreed.equipment],
                    ["Référent·e", data.agreed.referent],
                  ] as const
                ).map(([label, val]) => (
                  <div key={label} className="bo-li" style={{ padding: "8px 14px", fontSize: 14 }}>
                    <span style={{ width: 78, flexShrink: 0, color: "#5b6478" }}>{label}</span>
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
                      {val}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Le déroulé personnel */}
            {data.timeline.length > 0 && (
              <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span className="bo-k">Le déroulé</span>
                <div className="bo-list" style={{ padding: "8px 14px" }}>
                  {data.timeline.map((step, idx) => {
                    const dotStyle =
                      step.state === "done"
                        ? { background: "#1e6b34", color: "#ffffff" }
                        : step.state === "current"
                        ? { background: "#ff7a45", color: "#1a2138" }
                        : { background: "#ede8db", color: "#5b6478" };
                    return (
                      <div key={step.code} style={{ display: "flex", alignItems: "center", gap: 12, padding: "6px 0" }}>
                        <span
                          style={{
                            width: 20,
                            height: 20,
                            borderRadius: 10,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 11,
                            fontWeight: 700,
                            flexShrink: 0,
                            ...dotStyle,
                          }}
                        >
                          {step.state === "done" ? "✓" : idx + 1}
                        </span>
                        <span
                          style={{
                            flexGrow: 1,
                            fontSize: 15,
                            fontWeight: step.state === "current" ? 700 : 400,
                            color: step.state === "upcoming" ? "#5b6478" : "#1a2138",
                          }}
                        >
                          {step.label}
                        </span>
                        {step.dateLabel && <span className="bo-hint">{step.dateLabel}</span>}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}

        {!loading && data && !messagesOpen && activeTab === "lieu" && (
          data.profile.proposition_type === "Concert / musique" ? (
            <BoArtistConcertSlot profileId={profileId} />
          ) : (
            <BoArtistVenue profileId={profileId} />
          )
        )}

        {!loading && data && !messagesOpen && activeTab === "jourj" && (
          jourjView === "equipment" ? (
            <BoArtistEquipment
              profileId={profileId}
              onBack={() => setJourjView("jourj")}
            />
          ) : jourjView === "prep" ? (
            <BoArtistPrep
              profileId={profileId}
              onBack={() => setJourjView("jourj")}
            />
          ) : (
            <div className="bo-stack">
              <div className="bo-row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="bo-btn bo-btn-secondary"
                  style={{ flex: 1, fontSize: 14 }}
                  onClick={() => setJourjView("prep")}
                >
                  Préparer mon installation
                </button>
                <button
                  type="button"
                  className="bo-btn bo-btn-secondary"
                  style={{ flex: 1, fontSize: 14 }}
                  onClick={() => setJourjView("equipment")}
                >
                  Demande matériel
                </button>
              </div>
              <BoArtistJourJ
                profileId={profileId}
                onOpenEquipment={() => setJourjView("equipment")}
              />
            </div>
          )
        )}
      </main>

      {/* Barre 3 onglets Artiste (V4-Accueil) */}
      <nav className="bo-tabbar" aria-label="Navigation artiste">
        <button
          type="button"
          className={!messagesOpen && activeTab === "accueil" ? "bo-tb on" : "bo-tb"}
          onClick={() => {
            setMessagesOpen(false);
            setActiveTab("accueil");
          }}
        >
          <Home size={22} />
          <span>Accueil</span>
        </button>
        <button
          type="button"
          className={!messagesOpen && activeTab === "lieu" ? "bo-tb on" : "bo-tb"}
          onClick={() => {
            setMessagesOpen(false);
            setActiveTab("lieu");
          }}
        >
          <MapPin size={22} />
          <span>Mon lieu</span>
        </button>
        <button
          type="button"
          className={!messagesOpen && activeTab === "jourj" ? "bo-tb on" : "bo-tb"}
          onClick={() => {
            setMessagesOpen(false);
            setActiveTab("jourj");
          }}
        >
          <Package size={22} />
          <span>Jour J</span>
        </button>
      </nav>
    </>
  );
}
