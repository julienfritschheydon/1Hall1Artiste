// L6.1–L6.3 — Messagerie unifiée Orga :
// - Fils par artiste (avec badges non lus) + section « À classer » (e-mails entrants inconnus)
// - Réponse dans l'appli avec option copie e-mail
// - Rattachement en 1 clic d'un e-mail « À classer » à une fiche artiste
// - Import manuel d'un e-mail Gmail (en complément du webhook Apps Script / Resend Inbound)

import React, { useCallback, useEffect, useState } from "react";
import {
  assignOrgaConversation,
  fetchOrgaConversation,
  fetchOrgaConversations,
  importInboundEmail,
  sendOrgaMessage,
  type BoConversationSummary,
  type BoMessageItem,
} from "../client/boClient";

export const BoOrgaMessages: React.FC = () => {
  const [conversations, setConversations] = useState<BoConversationSummary[]>([]);
  const [profiles, setProfiles] = useState<Array<{ id: string; displayName: string; discipline: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Thread ouvert
  const [activeConv, setActiveConv] = useState<{
    id: string;
    title: string;
    artistProfileId: string | null;
    unassignedEmail: string | null;
  } | null>(null);
  const [messages, setMessages] = useState<BoMessageItem[]>([]);
  const [reply, setReply] = useState("");
  const [sendEmailCopy, setSendEmailCopy] = useState(false);
  const [assignProfileId, setAssignProfileId] = useState("");

  // Import manuel e-mail Gmail
  const [showImport, setShowImport] = useState(false);
  const [impFrom, setImpFrom] = useState("");
  const [impSubject, setImpSubject] = useState("");
  const [impBody, setImpBody] = useState("");

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchOrgaConversations();
      setConversations(res.conversations);
      setProfiles(res.profiles);
      if (res.profiles.length > 0 && !assignProfileId) {
        setAssignProfileId(res.profiles[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger les messages.");
    } finally {
      setLoading(false);
    }
  }, [assignProfileId]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const openThread = async (c: BoConversationSummary) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetchOrgaConversation({ conversationId: c.id });
      setActiveConv({
        id: c.id,
        title: c.title,
        artistProfileId: res.conversation.artist_profile_id,
        unassignedEmail: res.conversation.unassigned_email,
      });
      setMessages(res.messages);
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ouverture impossible.");
    } finally {
      setBusy(false);
    }
  };

  const openNewThreadForProfile = async (profileId: string) => {
    const prof = profiles.find((p) => p.id === profileId);
    if (!prof) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetchOrgaConversation({ profileId });
      setActiveConv({
        id: res.conversation.id,
        title: prof.displayName,
        artistProfileId: profileId,
        unassignedEmail: null,
      });
      setMessages(res.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'ouvrir ce fil.");
    } finally {
      setBusy(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !reply.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await sendOrgaMessage({
        conversationId: activeConv.id,
        body: reply.trim(),
        sendEmailCopy,
      });
      setMessages((prev) => [...prev, res.message]);
      setReply("");
      if (res.emailSent) setNotice("Réponse envoyée dans l'appli et par e-mail.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Envoi impossible.");
    } finally {
      setBusy(false);
    }
  };

  const handleAssign = async () => {
    if (!activeConv || !assignProfileId) return;
    setBusy(true);
    setError(null);
    try {
      await assignOrgaConversation(activeConv.id, assignProfileId);
      setNotice("E-mail rattaché à la fiche artiste.");
      setActiveConv(null);
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rattachement impossible.");
    } finally {
      setBusy(false);
    }
  };

  const handleImportEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!impFrom.trim() || !impBody.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await importInboundEmail({
        from: impFrom.trim(),
        subject: impSubject.trim(),
        body: impBody.trim(),
      });
      setShowImport(false);
      setImpFrom("");
      setImpSubject("");
      setImpBody("");
      setNotice(
        res.matched
          ? "E-mail rattaché automatiquement à la fiche de l'artiste."
          : "Expéditeur inconnu : placé dans « À classer »."
      );
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import impossible.");
    } finally {
      setBusy(false);
    }
  };

  if (activeConv) {
    return (
      <main style={{ padding: "16px 14px 96px" }} className="bo-stack">
        <div className="bo-card bo-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <strong className="bo-h2">{activeConv.title}</strong>
            {activeConv.unassignedEmail && (
              <div className="bo-muted" style={{ fontSize: 13 }}>À classer ({activeConv.unassignedEmail})</div>
            )}
          </div>
          <button
            type="button"
            className="bo-btn bo-btn-secondary"
            onClick={() => {
              setActiveConv(null);
              void loadList();
            }}
          >
            ← Liste
          </button>
        </div>

        {error && <div className="bo-banner bo-banner-error">{error}</div>}
        {notice && <div className="bo-banner bo-banner-ok">{notice}</div>}

        {!activeConv.artistProfileId && (
          <div className="bo-card bo-stack" style={{ background: "#fff9f5" }}>
            <strong>Rattacher cet e-mail à une fiche artiste</strong>
            <div className="bo-row" style={{ gap: 8 }}>
              <select
                className="bo-input"
                value={assignProfileId}
                onChange={(e) => setAssignProfileId(e.target.value)}
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.displayName} {p.discipline ? `(${p.discipline})` : ""}
                  </option>
                ))}
              </select>
              <button type="button" className="bo-btn bo-btn-primary" disabled={busy} onClick={handleAssign}>
                Rattacher
              </button>
            </div>
          </div>
        )}

        <div className="bo-card bo-stack" style={{ minHeight: 200 }}>
          {messages.length === 0 ? (
            <p className="bo-muted" style={{ margin: 0 }}>Aucun message dans ce fil pour l&apos;instant.</p>
          ) : (
            messages.map((m) => {
              const isOrga = m.author_role === "orga";
              return (
                <div
                  key={m.id}
                  style={{
                    alignSelf: isOrga ? "flex-end" : "flex-start",
                    maxWidth: "88%",
                    padding: "10px 12px",
                    borderRadius: 12,
                    background: isOrga ? "var(--bo-navy)" : "#f3f5fb",
                    color: isOrga ? "#ffffff" : "var(--bo-navy)",
                    fontSize: 14,
                    lineHeight: 1.4,
                  }}
                >
                  {m.source === "email" && (
                    <div style={{ fontSize: 11, opacity: 0.8, marginBottom: 4 }}>
                      E-mail Gmail{m.subject ? ` · ${m.subject}` : ""}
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

        <form onSubmit={handleSendReply} className="bo-card bo-stack">
          <textarea
            className="bo-ta"
            rows={3}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder="Répondre à l'artiste…"
          />
          <label className="bo-row" style={{ gap: 8, cursor: "pointer", fontSize: 14 }}>
            <input
              type="checkbox"
              checked={sendEmailCopy}
              onChange={(e) => setSendEmailCopy(e.target.checked)}
              style={{ width: 18, height: 18 }}
            />
            Envoyer aussi une copie par e-mail
          </label>
          <button type="submit" className="bo-btn bo-btn-primary" disabled={busy || !reply.trim()}>
            Envoyer la réponse
          </button>
        </form>
      </main>
    );
  }

  return (
    <main style={{ padding: "16px 14px 96px" }} className="bo-stack">
      <div className="bo-card bo-row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <div>
          <h2 className="bo-h2" style={{ margin: 0 }}>Messagerie unifiée</h2>
          <span className="bo-muted" style={{ fontSize: 13 }}>
            Échanges dans l&apos;appli + e-mails reçus sur Gmail.
          </span>
        </div>
        <button
          type="button"
          className="bo-btn bo-btn-secondary"
          style={{ minHeight: 38, fontSize: 14 }}
          onClick={() => setShowImport((v) => !v)}
        >
          {showImport ? "Fermer" : "+ Importer un e-mail Gmail"}
        </button>
      </div>

      {error && <div className="bo-banner bo-banner-error">{error}</div>}
      {notice && <div className="bo-banner bo-banner-ok">{notice}</div>}

      {showImport && (
        <form onSubmit={handleImportEmail} className="bo-card bo-stack">
          <h3 className="bo-h3" style={{ margin: 0 }}>Classer un e-mail reçu sur Gmail</h3>
          <input
            className="bo-input"
            value={impFrom}
            onChange={(e) => setImpFrom(e.target.value)}
            placeholder="Expéditeur (ex. claire.mahe@exemple.fr)"
            required
          />
          <input
            className="bo-input"
            value={impSubject}
            onChange={(e) => setImpSubject(e.target.value)}
            placeholder="Objet (facultatif)"
          />
          <textarea
            className="bo-ta"
            rows={3}
            value={impBody}
            onChange={(e) => setImpBody(e.target.value)}
            placeholder="Contenu de l'e-mail…"
            required
          />
          <button type="submit" className="bo-btn bo-btn-primary" disabled={busy}>
            Importer dans la messagerie
          </button>
        </form>
      )}

      {/* Démarrer un échange avec n'importe quel artiste */}
      {profiles.length > 0 && (
        <div className="bo-card bo-row" style={{ gap: 8 }}>
          <select
            className="bo-input"
            aria-label="Choisir un artiste pour écrire"
            value={assignProfileId}
            onChange={(e) => setAssignProfileId(e.target.value)}
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.displayName}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="bo-btn bo-btn-secondary"
            disabled={busy}
            onClick={() => openNewThreadForProfile(assignProfileId)}
          >
            Écrire
          </button>
        </div>
      )}

      {loading ? (
        <div className="bo-card">
          <p className="bo-muted" style={{ margin: 0 }}>Chargement des conversations…</p>
        </div>
      ) : conversations.length === 0 ? (
        <div className="bo-card">
          <p className="bo-muted" style={{ margin: 0 }}>Aucune conversation pour l&apos;instant.</p>
        </div>
      ) : (
        <div className="bo-list">
          {conversations.map((c) => (
            <button
              key={c.id}
              type="button"
              className="bo-li"
              style={{
                width: "100%",
                border: 0,
                background: c.unreadByOrga > 0 ? "#fff9f5" : "#ffffff",
                cursor: "pointer",
                textAlign: "left",
                justifyContent: "space-between",
              }}
              onClick={() => openThread(c)}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 700, color: "var(--bo-navy)" }}>
                  {c.title}
                </div>
                <div
                  className="bo-muted"
                  style={{
                    fontSize: 13,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {c.lastSource === "email" ? "[E-mail] " : ""}
                  {c.lastSnippet || "Aucun message"}
                </div>
              </div>
              {c.unreadByOrga > 0 && (
                <span className="bo-pill" style={{ background: "#ff7a45", color: "#1a2138" }}>
                  {c.unreadByOrga}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </main>
  );
};
