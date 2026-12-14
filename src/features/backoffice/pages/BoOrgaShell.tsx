// Shell principal de l'espace Orga (/orga) — 5 onglets V4 :
// Accueil (« Où en est-on ? »), Artistes, Concerts, Matériel, Déroulé.

import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Home, ListChecks, Music, Package, Users } from "lucide-react";
import { fetchBoSession, type BoPerson } from "../client/boClient";
import { BoOrgaConcerts } from "../components/BoOrgaConcerts";
import { BoOrgaDeroule } from "../components/BoOrgaDeroule";
import { BoOrgaEquipment } from "../components/BoOrgaEquipment";
import { BoOrgaHome } from "../components/BoOrgaHome";
import { BoOrgaMessages } from "../components/BoOrgaMessages";
import { BoOrgaPlacement } from "../components/BoOrgaPlacement";
import { BoOrgaPrep } from "../components/BoOrgaPrep";
import { BoOrgaSelection } from "../components/BoOrgaSelection";
import "../theme.css";

type OrgaTab = "accueil" | "artistes" | "concerts" | "materiel" | "deroule";
type ArtistesSubTab = "selection" | "placement" | "venues" | "prep" | "messages";

export default function BoOrgaShell() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [person, setPerson] = useState<BoPerson | null>(null);
  const [activeTab, setActiveTab] = useState<OrgaTab>("accueil");
  const [artistesSubTab, setArtistesSubTab] = useState<ArtistesSubTab>("selection");

  useEffect(() => {
    let cancelled = false;
    fetchBoSession()
      .then((res) => {
        if (cancelled) return;
        setPerson(res.authenticated && res.person ? res.person : null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const isOrga = Boolean(person?.roles.includes("orga"));

  if (loading) {
    return (
      <div className="bo-v4">
        <div className="bo-v4-shell" style={{ padding: 24 }}>
          <span className="bo-hint">Vérification de votre accès orga…</span>
        </div>
      </div>
    );
  }

  if (!isOrga) {
    return (
      <div className="bo-v4">
        <div className="bo-v4-shell">
          <header className="bo-top">
            <span className="bo-h" style={{ fontSize: 18, fontWeight: 700 }}>1 Hall 1 Artiste</span>
            <span style={{ fontSize: 13, color: "#c9d0e6" }}>Espace Orga</span>
          </header>
          <main style={{ padding: "24px 20px", display: "flex", flexDirection: "column", gap: 16 }}>
            <h1 className="bo-h" style={{ margin: 0, fontSize: 24 }}>Accès réservé à l'équipe</h1>
            <span style={{ fontSize: 15, color: "#3d4459" }}>
              {person
                ? `Votre compte (${person.email}) n'a pas le rôle orga.`
                : "Connectez-vous avec votre adresse e-mail d'organisateur pour accéder à cet espace."}
            </span>
            <button type="button" className="bo-btn bo-btn-p" onClick={() => navigate("/artiste")}>
              Se connecter
            </button>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="bo-v4">
      <div className="bo-v4-shell">
        {activeTab === "accueil" && (
          <BoOrgaHome
            onNavigateTab={setActiveTab}
            onOpenLegacyAdmin={() => navigate("/admin")}
          />
        )}

        {activeTab === "artistes" && (
          <>
            <div
              style={{
                display: "flex",
                gap: 6,
                padding: "10px 16px",
                background: "#1a2138",
                borderTop: "1px solid #2b3556",
              }}
            >
              {(
                [
                  ["selection", "Sélection"],
                  ["placement", "Placer"],
                  ["venues", "Lieux"],
                  ["prep", "J-30"],
                  ["messages", "Messages"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setArtistesSubTab(id)}
                  style={{
                    flex: 1,
                    minHeight: 36,
                    borderRadius: 8,
                    border: "1px solid #4a5680",
                    background: artistesSubTab === id ? "#ff7a45" : "transparent",
                    color: artistesSubTab === id ? "#1a2138" : "#ffffff",
                    font: "inherit",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {artistesSubTab === "selection" && <BoOrgaSelection />}
            {artistesSubTab === "placement" && <BoOrgaPlacement mode="placement" />}
            {artistesSubTab === "venues" && <BoOrgaPlacement mode="venues" />}
            {artistesSubTab === "prep" && <BoOrgaPrep />}
            {artistesSubTab === "messages" && <BoOrgaMessages />}
          </>
        )}

        {activeTab === "concerts" && <BoOrgaConcerts />}

        {activeTab === "deroule" && <BoOrgaDeroule />}

        {activeTab === "materiel" && (
          <>
            <header className="bo-top">
              <span className="bo-h" style={{ fontSize: 18, fontWeight: 700 }}>Matériel</span>
              <button
                type="button"
                className="bo-pill"
                style={{ background: "#33406a", color: "#ffffff", border: 0, cursor: "pointer" }}
                onClick={() => navigate("/referent")}
              >
                Vue Référent →
              </button>
            </header>
            <main style={{ padding: "16px 14px 96px" }}>
              <BoOrgaEquipment />
            </main>
          </>
        )}

        {/* Barre 5 onglets Orga (V4-Orga-Accueil & V4-Orga-Deroule) */}
        <nav className="bo-tabbar" aria-label="Navigation orga">
          {(
            [
              ["accueil", "Accueil", Home],
              ["artistes", "Artistes", Users],
              ["concerts", "Concerts", Music],
              ["materiel", "Matériel", Package],
              ["deroule", "Déroulé", ListChecks],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              className={activeTab === id ? "bo-tb on" : "bo-tb"}
              onClick={() => setActiveTab(id)}
            >
              <Icon size={21} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
