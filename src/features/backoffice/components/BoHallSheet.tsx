// L5.2 — Feuille de hall imprimable (pour référents, affichage sur place et équipe orga).

import React, { useEffect, useState } from "react";
import { fetchHallSheet, type BoHallSheetResponse } from "../client/boClient";

interface BoHallSheetProps {
  venueId: string;
  onClose: () => void;
}

export const BoHallSheet: React.FC<BoHallSheetProps> = ({ venueId, onClose }) => {
  const [data, setData] = useState<BoHallSheetResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchHallSheet(venueId)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Impossible de charger la feuille de hall.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [venueId]);

  return (
    <div className="bo-card bo-stack bo-print-sheet" style={{ background: "#ffffff" }}>
      <div className="bo-row bo-no-print" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <button type="button" className="bo-btn bo-btn-secondary" onClick={onClose}>
          ← Retour
        </button>
        <button type="button" className="bo-btn bo-btn-primary" onClick={() => window.print()}>
          Imprimer / PDF
        </button>
      </div>

      {loading && <p className="bo-muted">Chargement de la feuille de hall…</p>}
      {error && <div className="bo-banner bo-banner-error">{error}</div>}

      {!loading && data && (
        <div className="bo-stack">
          <div style={{ borderBottom: "2px solid var(--bo-navy)", paddingBottom: 10 }}>
            <div className="bo-k">Feuille de hall · 1 Hall 1 Artiste {data.edition.year}</div>
            <h2 className="bo-h1" style={{ margin: "4px 0" }}>{data.venue.name}</h2>
            {data.venue.address && <div className="bo-muted">{data.venue.address}</div>}
            <div className="bo-muted" style={{ marginTop: 4 }}>
              Point de livraison Mairie : <strong>{data.venue.deliveryPoint}</strong>
              {data.edition.delivery_date ? ` · Livraison : ${data.edition.delivery_date}` : ""}
            </div>
            {data.referent && (
              <div style={{ marginTop: 6, fontSize: 14 }}>
                <strong>Référent·e :</strong> {data.referent.fullName}
                {data.referent.phone ? ` · ${data.referent.phone}` : ""}
                {data.referent.email ? ` · ${data.referent.email}` : ""}
              </div>
            )}
          </div>

          <section className="bo-stack" style={{ gap: 6 }}>
            <h3 className="bo-h3" style={{ margin: 0 }}>Artistes & matériel ({data.artists.length})</h3>
            {data.artists.length === 0 ? (
              <p className="bo-muted" style={{ margin: 0 }}>Aucun artiste placé dans ce lieu.</p>
            ) : (
              data.artists.map((a) => (
                <div
                  key={a.applicationId}
                  style={{
                    padding: "8px 10px",
                    border: "1px solid var(--bo-border)",
                    borderRadius: 10,
                  }}
                >
                  <div className="bo-row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
                    <strong>{a.artistName}</strong>
                    <span className="bo-muted" style={{ fontSize: 13 }}>
                      {a.discipline}
                      {a.zoneName ? ` · ${a.zoneName}` : ""}
                    </span>
                  </div>
                  <div className="bo-muted" style={{ fontSize: 13, marginTop: 3 }}>
                    Matériel : {a.equipment.length > 0 ? a.equipment.join(", ") : "Aucun"}
                    {a.phone ? ` · Tél. ${a.phone}` : ""}
                  </div>
                  <div className="bo-muted" style={{ fontSize: 12, marginTop: 2 }}>
                    Checklist J-30 : {a.checklistDone} / {a.checklistTotal}
                  </div>
                </div>
              ))
            )}
          </section>

          {data.collective.length > 0 && (
            <section className="bo-stack" style={{ gap: 4 }}>
              <h3 className="bo-h3" style={{ margin: 0 }}>Matériel collectif du lieu</h3>
              {data.collective.map((c, idx) => (
                <div key={idx} style={{ fontSize: 14 }}>
                  <strong>{c.label} :</strong> {c.equipment.join(", ") || "Aucun"}
                </div>
              ))}
            </section>
          )}

          <section className="bo-stack" style={{ gap: 6 }}>
            <h3 className="bo-h3" style={{ margin: 0 }}>Contraintes pratiques du hall</h3>
            {data.facts.length === 0 ? (
              <p className="bo-muted" style={{ margin: 0 }}>Aucune contrainte particulière renseignée.</p>
            ) : (
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {data.facts.map((f) => (
                  <li key={f.id} style={{ marginBottom: 4, fontSize: 14 }}>
                    <strong>{f.label}</strong>
                    {f.details ? ` — ${f.details}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
