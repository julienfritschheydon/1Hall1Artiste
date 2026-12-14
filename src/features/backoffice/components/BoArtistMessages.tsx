// L6.1 — Messagerie artiste ↔ équipe orga (disposition V4-Assistant, sans IA en Phase 6).

import React, { useCallback, useEffect, useState } from "react";
import {
  fetchArtistMessages,
  sendArtistMessage,
  type BoMessageItem,
} from "../client/boClient";

interface BoArtistMessagesProps {
  profileId?: string;
  contextScreen?: string;
  onBack: () => void;
}

export const BoArtistMessages: React.FC<BoArtistMessagesProps> = ({
  profileId,
  contextScreen = "accueil",
  onBack,
}) => {
  const [messages, setMessages] = useState<BoMessageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchArtistMessages(profileId);
      setMessages(res.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger vos messages.");
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setSending(true);
    setError(null);
    try {
      const res = await sendArtistMessage({
        profileId,
        body: draft.trim(),
        contextScreen,
      });
      setMessages((prev) => [...prev, res.message]);
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'envoyer le message.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bo-stack">
      <div className="bo-card bo-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2 className="bo-h2" style={{ margin: 0 }}>Écrire à l&apos;équipe</h2>
          <span className="bo-muted" style={{ fontSize: 13 }}>
            Tous vos échanges 2027 au même endroit.
          </span>
        </div>
        <button type="button" className="bo-btn bo-btn-ghost" onClick={onBack}>
          Retour
        </button>
      </div>

      {error && <div className="bo-banner bo-banner-error">{error}</div>}

      <div className="bo-card bo-stack" style={{ minHeight: 220 }}>
        {loading ? (
          <p className="bo-muted" style={{ margin: 0 }}>Chargement…</p>
        ) : messages.length === 0 ? (
          <p className="bo-muted" style={{ margin: 0 }}>
            Posez votre question ci-dessous : lieu, matériel, installation, horaires… L&apos;équipe vous répond ici.
          </p>
        ) : (
          messages.map((m) => {
            const isArtist = m.author_role === "artist";
            return (
              <div
                key={m.id}
                style={{
                  alignSelf: isArtist ? "flex-end" : "flex-start",
                  maxWidth: "86%",
                  padding: "10px 12px",
                  borderRadius: 12,
                  background: isArtist ? "var(--bo-navy)" : "#f3f5fb",
                  color: isArtist ? "#ffffff" : "var(--bo-navy)",
                  fontSize: 15,
                  lineHeight: 1.4,
                }}
              >
                {m.source === "email" && (
                  <div style={{ fontSize: 11, opacity: 0.8, marginBottom: 4 }}>
                    Par e-mail{m.subject ? ` · ${m.subject}` : ""}
                  </div>
                )}
                <div style={{ whiteSpace: "pre-wrap" }}>{m.body}</div>
                <div style={{ fontSize: 11, opacity: 0.7, marginTop: 4, textAlign: "right" }}>
                  {new Date(m.created_at).toLocaleString("fr-FR", {
                    day: "2-digit",
                    month: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      <form onSubmit={handleSend} className="bo-card bo-stack">
        <textarea
          className="bo-ta"
          rows={3}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Écrivez votre question à l'équipe…"
        />
        <button type="submit" className="bo-btn bo-btn-primary" disabled={sending || !draft.trim()}>
          {sending ? "Envoi…" : "Envoyer"}
        </button>
      </form>
    </div>
  );
};
