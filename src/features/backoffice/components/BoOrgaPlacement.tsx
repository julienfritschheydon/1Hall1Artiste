// L3.2, L3.3 & L3.5 — Placement des artistes retenus (V4-Orga-Placer),
// Fiches des lieux (V4-Orga-Lieu) et liste filtrable des artistes (V4-Orga-Artistes).

import React, { useEffect, useMemo, useState } from "react";
import {
  fetchOrgaPlacements,
  proposePlacement,
  saveOrgaVenue,
  type BoPlacementArtist,
  type BoVenueFull,
} from "../client/boClient";

interface BoOrgaPlacementProps {
  mode: "placement" | "venues";
}

export function BoOrgaPlacement({ mode }: BoOrgaPlacementProps) {
  const [artists, setArtists] = useState<BoPlacementArtist[]>([]);
  const [venues, setVenues] = useState<BoVenueFull[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filtre & sélection artiste (L3.3 & L3.5)
  const [search, setSearch] = useState("");
  const [onlyUnplaced, setOnlyUnplaced] = useState(false);
  const [selectedArtistId, setSelectedArtistId] = useState<string>("");
  const [selectedVenueId, setSelectedVenueId] = useState<string>("");
  const [selectedZoneId, setSelectedZoneId] = useState<string>("");

  // Ajout contrainte / zone sur fiche lieu (L3.2)
  const [openVenueId, setOpenVenueId] = useState<string | null>(null);
  const [newFactLabel, setNewFactLabel] = useState("");
  const [newZoneName, setNewZoneName] = useState("");

  async function reload() {
    const res = await fetchOrgaPlacements();
    setArtists(res.artists);
    setVenues(res.venues);
    if (!selectedArtistId && res.artists.length > 0) {
      const firstUnplaced = res.artists.find((a) => !a.placement) ?? res.artists[0];
      setSelectedArtistId(firstUnplaced.id);
    }
    if (!selectedVenueId && res.venues.length > 0) {
      setSelectedVenueId(res.venues[0].id);
    }
  }

  useEffect(() => {
    let cancelled = false;
    fetchOrgaPlacements()
      .then((res) => {
        if (cancelled) return;
        setArtists(res.artists);
        setVenues(res.venues);
        const firstUnplaced = res.artists.find((a) => !a.placement) ?? res.artists[0];
        if (firstUnplaced) setSelectedArtistId(firstUnplaced.id);
        if (res.venues.length > 0) {
          setSelectedVenueId(res.venues[0].id);
          setOpenVenueId(res.venues[0].id);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Impossible de charger le placement.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredArtists = useMemo(() => {
    const q = search.trim().toLowerCase();
    return artists.filter((a) => {
      if (onlyUnplaced && a.placement) return false;
      if (!q) return true;
      return (
        a.display_name.toLowerCase().includes(q) ||
        a.discipline.toLowerCase().includes(q) ||
        a.proposition_type.toLowerCase().includes(q)
      );
    });
  }, [artists, search, onlyUnplaced]);

  const currentArtist =
    artists.find((a) => a.id === selectedArtistId) ?? filteredArtists[0] ?? null;
  const chosenVenue = venues.find((v) => v.id === selectedVenueId) ?? null;

  async function handlePropose() {
    if (!currentArtist || !selectedVenueId) return;
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      await proposePlacement({
        applicationId: currentArtist.id,
        venueId: selectedVenueId,
        venueZoneId: selectedZoneId || null,
      });
      await reload();
      setFeedback(`Proposé à ${currentArtist.display_name} · en attente de confirmation.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de proposer ce lieu.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddFact(venueId: string) {
    if (!newFactLabel.trim()) return;
    setError(null);
    setSaving(true);
    try {
      await saveOrgaVenue({ op: "add-fact", venueId, label: newFactLabel.trim(), category: "other" });
      setNewFactLabel("");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'ajouter la contrainte.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddZone(venueId: string) {
    if (!newZoneName.trim()) return;
    setError(null);
    setSaving(true);
    try {
      await saveOrgaVenue({ op: "add-zone", venueId, name: newZoneName.trim() });
      setNewZoneName("");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'ajouter la zone.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main style={{ padding: "20px 16px 90px" }}>
        <span className="bo-hint">Chargement…</span>
      </main>
    );
  }

  return (
    <main style={{ padding: "14px 16px 90px", display: "flex", flexDirection: "column", gap: 16 }}>
      {error && <div className="bo-alert-error" role="alert">{error}</div>}
      {feedback && <div className="bo-alert-ok" role="status">{feedback}</div>}

      {/* ================================================================ */}
      {/* VUE 1 : PLACEMENT & LISTE ARTISTES (L3.3 & L3.5)                 */}
      {/* ================================================================ */}
      {mode === "placement" && (
        <>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              className="bo-inp"
              style={{ height: 44 }}
              placeholder="Rechercher un artiste retenu…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button
              type="button"
              className={onlyUnplaced ? "bo-chip on" : "bo-chip"}
              style={{ flexShrink: 0 }}
              onClick={() => setOnlyUnplaced((v) => !v)}
            >
              À placer
            </button>
          </div>

          {filteredArtists.length === 0 ? (
            <div className="bo-card">
              <span className="bo-hint">
                Aucun artiste retenu à afficher. Retenez d'abord des candidatures dans l'onglet Sélection.
              </span>
            </div>
          ) : (
            <>
              {/* Liste rapide des artistes retenus */}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {filteredArtists.map((a) => {
                  const active = currentArtist?.id === a.id;
                  const statusDot =
                    a.placement?.status === "confirmed"
                      ? " ✓"
                      : a.placement?.status === "proposed"
                      ? " · proposé"
                      : "";
                  return (
                    <button
                      key={a.id}
                      type="button"
                      className={active ? "bo-chip on" : "bo-chip"}
                      onClick={() => {
                        setSelectedArtistId(a.id);
                        if (a.placement?.venue_id) setSelectedVenueId(a.placement.venue_id);
                        setSelectedZoneId(a.placement?.venue_zone_id || "");
                        setFeedback(null);
                      }}
                    >
                      {a.display_name}
                      {statusDot}
                    </button>
                  );
                })}
              </div>

              {currentArtist && (
                <>
                  {/* Carte artiste sélectionné */}
                  <div className="bo-card" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <strong style={{ fontSize: 17 }}>{currentArtist.display_name}</strong>
                    <span style={{ fontSize: 14, color: "#4a5d94" }}>
                      {currentArtist.discipline || currentArtist.proposition_type} ·{" "}
                      {currentArtist.days_mode === "sat"
                        ? "samedi seulement"
                        : currentArtist.days_mode === "sun"
                        ? "dimanche seulement"
                        : "les deux jours"}
                    </span>
                    <span className="bo-hint">
                      {[
                        currentArtist.dispositions.join(", "),
                        currentArtist.artwork_count ? `${currentArtist.artwork_count} œuvres` : "",
                        currentArtist.desired_neighbor ? `près de ${currentArtist.desired_neighbor}` : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>

                  {/* Lieux possibles */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <span className="bo-k">Lieux possibles</span>
                    {venues.map((v) => {
                      const active = selectedVenueId === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => {
                            setSelectedVenueId(v.id);
                            setSelectedZoneId("");
                          }}
                          style={{
                            boxSizing: "border-box",
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                            width: "100%",
                            padding: 14,
                            borderRadius: 14,
                            border: active ? "2px solid #1a2138" : "1px solid #e4dfd0",
                            background: "#ffffff",
                            textAlign: "left",
                            cursor: "pointer",
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, width: "100%" }}>
                            <strong style={{ fontSize: 16 }}>{v.name}</strong>
                            <span className="bo-hint">
                              {v.placedCount} / {v.capacity} places
                            </span>
                          </div>
                          {v.facts.length > 0 && (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                              {v.facts.slice(0, 3).map((f) => (
                                <span
                                  key={f.id}
                                  className="bo-pill"
                                  style={{ background: "#fdecc8", color: "#6b4000" }}
                                >
                                  {f.label}
                                </span>
                              ))}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Zones du lieu sélectionné */}
                  {chosenVenue && chosenVenue.zones.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <span className="bo-k">Zone dans le lieu</span>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                        {chosenVenue.zones.map((z) => (
                          <button
                            key={z.id}
                            type="button"
                            className={selectedZoneId === z.id ? "bo-chip on" : "bo-chip"}
                            onClick={() => setSelectedZoneId(z.id)}
                          >
                            {z.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    className="bo-btn bo-btn-p"
                    disabled={saving || !selectedVenueId}
                    onClick={() => void handlePropose()}
                  >
                    {saving ? "Enregistrement…" : `Proposer ce lieu à ${currentArtist.display_name}`}
                  </button>
                  <span className="bo-hint" style={{ textAlign: "center" }}>
                    L'artiste reçoit une tâche « Confirmer son lieu ». Sans réponse sous 7 jours, une relance part.
                  </span>
                </>
              )}
            </>
          )}
        </>
      )}

      {/* ================================================================ */}
      {/* VUE 2 : FICHES DES LIEUX (L3.2)                                  */}
      {/* ================================================================ */}
      {mode === "venues" && (
        <div className="bo-list">
          {venues.map((v) => {
            const isOpen = openVenueId === v.id;
            return (
              <div key={v.id} style={{ borderTop: "1px solid #f0ebdd" }}>
                <button
                  type="button"
                  onClick={() => setOpenVenueId(isOpen ? null : v.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    width: "100%",
                    minHeight: 52,
                    padding: "10px 14px",
                    border: 0,
                    background: isOpen ? "#fff6ef" : "#ffffff",
                    font: "inherit",
                    textAlign: "left",
                    cursor: "pointer",
                  }}
                >
                  <div>
                    <strong style={{ fontSize: 15 }}>{v.name}</strong>
                    <div className="bo-hint">
                      {v.placedCount}/{v.capacity} places ·{" "}
                      {v.referent ? `Réf. ${v.referent.full_name}` : "Sans référent"}
                    </div>
                  </div>
                  <span className="bo-hint">{isOpen ? "▲" : "▼"}</span>
                </button>

                {isOpen && (
                  <div style={{ padding: "8px 14px 16px", display: "flex", flexDirection: "column", gap: 12 }}>
                    <div>
                      <div className="bo-k" style={{ marginBottom: 6 }}>Contraintes (« Ce qu'il faut savoir »)</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                        {v.facts.length === 0 ? (
                          <span className="bo-hint">Aucune contrainte enregistrée.</span>
                        ) : (
                          v.facts.map((f) => (
                            <span key={f.id} className="bo-pill" style={{ background: "#fdecc8", color: "#6b4000" }}>
                              {f.label}
                            </span>
                          ))
                        )}
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <input
                          className="bo-inp"
                          style={{ height: 42 }}
                          placeholder="Ex. : Lumière sur minuterie"
                          value={newFactLabel}
                          onChange={(e) => setNewFactLabel(e.target.value)}
                        />
                        <button
                          type="button"
                          className="bo-btn bo-btn-s"
                          style={{ minHeight: 42, fontSize: 14 }}
                          disabled={saving}
                          onClick={() => void handleAddFact(v.id)}
                        >
                          Ajouter
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="bo-k" style={{ marginBottom: 6 }}>Zones ({v.zones.length})</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                        {v.zones.length === 0 ? (
                          <span className="bo-hint">Aucune zone définie.</span>
                        ) : (
                          v.zones.map((z) => (
                            <span key={z.id} className="bo-pill" style={{ background: "#e6ebf7", color: "#33406a" }}>
                              {z.name}
                            </span>
                          ))
                        )}
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <input
                          className="bo-inp"
                          style={{ height: 42 }}
                          placeholder="Ex. : Mur nord"
                          value={newZoneName}
                          onChange={(e) => setNewZoneName(e.target.value)}
                        />
                        <button
                          type="button"
                          className="bo-btn bo-btn-s"
                          style={{ minHeight: 42, fontSize: 14 }}
                          disabled={saving}
                          onClick={() => void handleAddZone(v.id)}
                        >
                          Ajouter
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
