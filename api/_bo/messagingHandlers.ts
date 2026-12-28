// Phase 6 (L6.1–L6.3) — Messagerie unifiée artiste ↔ orga + rattachement d'e-mails entrants (Gmail / Resend).

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { clientIp } from "../_admin.js";
import { writeAuditLog } from "./audit.js";
import { normalizeEmail, resolveAuthContext } from "./auth.js";
import { getSupabaseAdmin } from "./db.js";
import { getActiveEditionForEquipment } from "./equipmentHandlers.js";
import { sendTransactionalEmail } from "./mailer.js";
import { requireArtistProfileAccess, requireAuth, requireRole } from "./permissions.js";
import { BoHttpError } from "./types.js";

/**
 * Extrait l'adresse e-mail propre depuis un en-tête "Nom <email@domaine.fr>" ou "email@domaine.fr".
 */
export function extractEmailAddress(raw: string): string {
  const s = String(raw || "").trim();
  const angle = s.match(/<([^<>@\s]+@[^<>@\s]+)>/);
  if (angle) return normalizeEmail(angle[1]);
  const plain = s.match(/([^\s<>@]+@[^\s<>@]+)/);
  return plain ? normalizeEmail(plain[1]) : "";
}

/**
 * Nettoie un corps d'e-mail entrant en retirant les citations de réponse Gmail ("Le ... a écrit :", "On ... wrote:").
 */
export function cleanInboundEmailBody(raw: string): string {
  const text = String(raw || "").replace(/\r\n/g, "\n").trim();
  const lines = text.split("\n");
  const kept: string[] = [];
  for (const line of lines) {
    if (
      /^Le\s.+a\s+écrit\s*:/i.test(line.trim()) ||
      /^On\s.+wrote\s*:/i.test(line.trim()) ||
      /^---+\s*Message d'origine/i.test(line.trim()) ||
      /^---+\s*Original Message/i.test(line.trim())
    ) {
      break;
    }
    if (line.trim().startsWith(">")) continue;
    kept.push(line);
  }
  return kept.join("\n").trim().slice(0, 4000) || text.slice(0, 4000);
}

async function getOrCreateArtistConversation(editionId: string, artistProfileId: string) {
  const db = getSupabaseAdmin();
  const { data: existing } = await db
    .from("conversations")
    .select("*")
    .eq("edition_id", editionId)
    .eq("artist_profile_id", artistProfileId)
    .maybeSingle();
  if (existing) return existing;

  const { data: created, error } = await db
    .from("conversations")
    .insert({ edition_id: editionId, artist_profile_id: artistProfileId })
    .select("*")
    .single();
  if (error || !created) {
    throw new BoHttpError(500, "Impossible d'ouvrir la conversation.", "CONVERSATION_CREATE_FAILED");
  }
  return created;
}

export async function handleArtistMessagesGet(req: VercelRequest, res: VercelResponse) {
  const ctx = requireAuth(await resolveAuthContext(req));
  const profileId =
    String(Array.isArray(req.query.profileId) ? req.query.profileId[0] : req.query.profileId || "").trim() ||
    ctx.artistProfileIds[0] ||
    "";
  if (!profileId) throw new BoHttpError(404, "Aucune fiche artiste.", "NO_PROFILE");
  requireArtistProfileAccess(ctx, profileId);

  const edition = await getActiveEditionForEquipment();
  const conv = await getOrCreateArtistConversation(String(edition.id), profileId);
  const db = getSupabaseAdmin();

  const { data: messages } = await db
    .from("messages")
    .select("*")
    .eq("conversation_id", conv.id)
    .order("created_at", { ascending: true });

  if (Number(conv.unread_by_artist || 0) > 0) {
    await db.from("conversations").update({ unread_by_artist: 0 }).eq("id", conv.id);
  }

  return res.status(200).json({
    conversation: { ...conv, unread_by_artist: 0 },
    messages: messages ?? [],
  });
}

export async function handleArtistMessageSend(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireAuth(await resolveAuthContext(req));
  const body = (req.body || {}) as Record<string, unknown>;
  const profileId = String(body.profileId || ctx.artistProfileIds[0] || "").trim();
  const text = String(body.body || "").trim().slice(0, 3000);
  const contextScreen = String(body.contextScreen || "").trim().slice(0, 60);

  if (!profileId) throw new BoHttpError(400, "profileId requis.", "MISSING_PROFILE");
  if (!text) throw new BoHttpError(400, "Votre message est vide.", "EMPTY_MESSAGE");
  requireArtistProfileAccess(ctx, profileId);

  const edition = await getActiveEditionForEquipment();
  const conv = await getOrCreateArtistConversation(String(edition.id), profileId);
  const db = getSupabaseAdmin();

  const { data: msg, error } = await db
    .from("messages")
    .insert({
      conversation_id: conv.id,
      author_person_id: ctx.person.id,
      author_role: "artist",
      source: "app",
      context_screen: contextScreen,
      body: text,
    })
    .select("*")
    .single();
  if (error || !msg) throw new BoHttpError(500, "Envoi impossible.", "MESSAGE_SEND_FAILED");

  await db
    .from("conversations")
    .update({
      last_message_at: msg.created_at,
      unread_by_orga: Number(conv.unread_by_orga || 0) + 1,
      unread_by_artist: 0,
    })
    .eq("id", conv.id);

  return res.status(200).json({ ok: true, message: msg });
}

export async function handleOrgaConversationsList(req: VercelRequest, res: VercelResponse) {
  requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEditionForEquipment();
  const db = getSupabaseAdmin();

  const [{ data: conversations }, { data: profiles }] = await Promise.all([
    db
      .from("conversations")
      .select("*")
      .eq("edition_id", edition.id)
      .order("unread_by_orga", { ascending: false })
      .order("last_message_at", { ascending: false }),
    db.from("artist_profiles").select("id, display_name, discipline").order("display_name", { ascending: true }),
  ]);

  const convRows = conversations ?? [];
  const convIds = convRows.map((c) => String(c.id));
  const { data: lastMsgs } =
    convIds.length > 0
      ? await db
          .from("messages")
          .select("conversation_id, body, source, author_role, created_at")
          .in("conversation_id", convIds)
          .order("created_at", { ascending: false })
      : { data: [] };

  const lastMsgMap = new Map<string, { body: string; source: string; author_role: string; created_at: string }>();
  for (const m of lastMsgs ?? []) {
    const cid = String(m.conversation_id);
    if (!lastMsgMap.has(cid)) {
      lastMsgMap.set(cid, {
        body: String(m.body),
        source: String(m.source),
        author_role: String(m.author_role),
        created_at: String(m.created_at),
      });
    }
  }

  const profMap = new Map((profiles ?? []).map((p) => [String(p.id), p]));

  const items = convRows.map((c) => {
    const prof = c.artist_profile_id ? profMap.get(String(c.artist_profile_id)) : undefined;
    const last = lastMsgMap.get(String(c.id));
    return {
      id: String(c.id),
      artistProfileId: c.artist_profile_id ? String(c.artist_profile_id) : null,
      title: prof ? String(prof.display_name) : `À classer · ${String(c.unassigned_email || "Inconnu")}`,
      discipline: prof ? String(prof.discipline || "") : "E-mail entrant",
      unassignedEmail: c.unassigned_email ? String(c.unassigned_email) : null,
      unreadByOrga: Number(c.unread_by_orga || 0),
      lastMessageAt: String(c.last_message_at),
      lastSnippet: last ? last.body.slice(0, 110) : "",
      lastSource: last?.source || "app",
    };
  });

  return res.status(200).json({
    conversations: items,
    totalUnread: items.reduce((acc, i) => acc + i.unreadByOrga, 0),
    unassignedCount: items.filter((i) => !i.artistProfileId).length,
    profiles: (profiles ?? []).map((p) => ({
      id: String(p.id),
      displayName: String(p.display_name),
      discipline: String(p.discipline || ""),
    })),
  });
}

export async function handleOrgaConversationGet(req: VercelRequest, res: VercelResponse) {
  requireRole(await resolveAuthContext(req), "orga");
  const conversationId = String(
    Array.isArray(req.query.conversationId) ? req.query.conversationId[0] : req.query.conversationId || ""
  ).trim();
  const profileId = String(
    Array.isArray(req.query.profileId) ? req.query.profileId[0] : req.query.profileId || ""
  ).trim();

  const edition = await getActiveEditionForEquipment();
  const db = getSupabaseAdmin();

  let conv: Record<string, unknown> | null = null;
  if (conversationId) {
    const { data } = await db.from("conversations").select("*").eq("id", conversationId).maybeSingle();
    conv = data;
  } else if (profileId) {
    conv = await getOrCreateArtistConversation(String(edition.id), profileId);
  }

  if (!conv) throw new BoHttpError(404, "Conversation introuvable.", "CONVERSATION_NOT_FOUND");

  const { data: messages } = await db
    .from("messages")
    .select("*")
    .eq("conversation_id", conv.id)
    .order("created_at", { ascending: true });

  if (Number(conv.unread_by_orga || 0) > 0) {
    await db.from("conversations").update({ unread_by_orga: 0 }).eq("id", conv.id);
  }

  return res.status(200).json({
    conversation: { ...conv, unread_by_orga: 0 },
    messages: messages ?? [],
  });
}

export async function handleOrgaMessageSend(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const body = (req.body || {}) as Record<string, unknown>;
  const conversationId = String(body.conversationId || "").trim();
  const text = String(body.body || "").trim().slice(0, 3000);
  const sendEmailCopy = Boolean(body.sendEmailCopy);

  if (!conversationId || !text) {
    throw new BoHttpError(400, "Conversation et message requis.", "MISSING_FIELDS");
  }

  const db = getSupabaseAdmin();
  const { data: conv } = await db.from("conversations").select("*").eq("id", conversationId).maybeSingle();
  if (!conv) throw new BoHttpError(404, "Conversation introuvable.", "CONVERSATION_NOT_FOUND");

  const { data: msg, error } = await db
    .from("messages")
    .insert({
      conversation_id: conv.id,
      author_person_id: ctx.person.id,
      author_role: "orga",
      source: "app",
      body: text,
    })
    .select("*")
    .single();
  if (error || !msg) throw new BoHttpError(500, "Envoi impossible.", "MESSAGE_SEND_FAILED");

  await db
    .from("conversations")
    .update({
      last_message_at: msg.created_at,
      unread_by_orga: 0,
      unread_by_artist: Number(conv.unread_by_artist || 0) + 1,
    })
    .eq("id", conv.id);

  // Copie e-mail si demandé ou si l'artiste préfère l'e-mail
  let emailSent = false;
  if (conv.artist_profile_id) {
    const { data: members } = await db
      .from("artist_profile_members")
      .select("person_id")
      .eq("artist_profile_id", conv.artist_profile_id)
      .limit(1);
    const pid = members?.[0]?.person_id;
    if (pid) {
      const { data: person } = await db
        .from("people")
        .select("email, full_name, preferred_channel")
        .eq("id", pid)
        .maybeSingle();
      if (person?.email && (sendEmailCopy || person.preferred_channel === "email")) {
        const mail = await sendTransactionalEmail({
          to: String(person.email),
          subject: "Nouveau message de l'équipe — 1 Hall 1 Artiste",
          text: `${text}\n\n---\nRépondez dans votre espace artiste ou directement à cet e-mail.`,
          html: `<p>${text.replace(/\n/g, "<br/>")}</p><hr/><p style="color:#5b6478;font-size:13px;">Répondez dans votre espace artiste ou directement à cet e-mail.</p>`,
        });
        emailSent = mail.ok;
      }
    }
  }

  return res.status(200).json({ ok: true, message: msg, emailSent });
}

export async function handleOrgaConversationAssign(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const body = (req.body || {}) as Record<string, unknown>;
  const conversationId = String(body.conversationId || "").trim();
  const artistProfileId = String(body.artistProfileId || "").trim();
  if (!conversationId || !artistProfileId) {
    throw new BoHttpError(400, "conversationId et artistProfileId requis.", "MISSING_FIELDS");
  }

  const db = getSupabaseAdmin();
  const { data: srcConv } = await db.from("conversations").select("*").eq("id", conversationId).maybeSingle();
  if (!srcConv) throw new BoHttpError(404, "Conversation introuvable.", "CONVERSATION_NOT_FOUND");

  // Vérifier si une conversation existe déjà pour cette fiche artiste
  const { data: targetConv } = await db
    .from("conversations")
    .select("*")
    .eq("edition_id", srcConv.edition_id)
    .eq("artist_profile_id", artistProfileId)
    .maybeSingle();

  let finalConvId = conversationId;
  if (targetConv && targetConv.id !== srcConv.id) {
    // Fusionner les messages dans la conversation existante
    await db
      .from("messages")
      .update({ conversation_id: targetConv.id })
      .eq("conversation_id", srcConv.id);
    await db
      .from("conversations")
      .update({
        last_message_at: new Date().toISOString(),
        unread_by_orga: Number(targetConv.unread_by_orga || 0) + Number(srcConv.unread_by_orga || 0),
      })
      .eq("id", targetConv.id);
    await db.from("conversations").delete().eq("id", srcConv.id);
    finalConvId = String(targetConv.id);
  } else {
    await db
      .from("conversations")
      .update({ artist_profile_id: artistProfileId, unassigned_email: null })
      .eq("id", srcConv.id);
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "orga.conversation_assigned",
    entityType: "conversations",
    entityId: finalConvId,
    payload: { artistProfileId },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, conversationId: finalConvId });
}

/**
 * L6.2 — Ingestion d'e-mail entrant (compatible Gmail Apps Script, Resend Inbound, ou import manuel Orga).
 */
export async function handleInboundEmail(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");

  const secretHeader = String(req.headers["x-bo-inbound-secret"] || "").trim();
  const expectedSecret = process.env.BO_INBOUND_SECRET || "";
  const authorizedByWebhook = Boolean(expectedSecret && secretHeader && secretHeader === expectedSecret);

  if (!authorizedByWebhook) {
    // Fallback : autoriser un organisateur connecté à importer manuellement un e-mail Gmail
    requireRole(await resolveAuthContext(req), "orga");
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const fromEmail = extractEmailAddress(String(body.from || body.sender || ""));
  const subject = String(body.subject || "").trim().slice(0, 200);
  const cleanedBody = cleanInboundEmailBody(String(body.text || body.body || ""));
  const externalMessageId = body.messageId ? String(body.messageId).trim().slice(0, 200) : null;
  const externalEmailUrl = body.emailUrl ? String(body.emailUrl).trim().slice(0, 400) : null;

  if (!fromEmail || !cleanedBody) {
    throw new BoHttpError(400, "Expéditeur (from) et contenu (body) requis.", "MISSING_EMAIL_FIELDS");
  }

  const db = getSupabaseAdmin();

  // Déduplication idempotente sur external_message_id
  if (externalMessageId) {
    const { data: dup } = await db
      .from("messages")
      .select("id, conversation_id")
      .eq("external_message_id", externalMessageId)
      .maybeSingle();
    if (dup) {
      return res.status(200).json({ ok: true, duplicate: true, conversationId: dup.conversation_id });
    }
  }

  const edition = await getActiveEditionForEquipment();

  // Chercher si l'adresse e-mail correspond à une fiche artiste connue
  const { data: person } = await db
    .from("people")
    .select("id")
    .eq("email_normalized", fromEmail)
    .maybeSingle();

  let artistProfileId: string | null = null;
  if (person) {
    const { data: member } = await db
      .from("artist_profile_members")
      .select("artist_profile_id")
      .eq("person_id", person.id)
      .order("is_primary", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (member) artistProfileId = String(member.artist_profile_id);
  }

  let conv: Record<string, unknown>;
  if (artistProfileId) {
    conv = await getOrCreateArtistConversation(String(edition.id), artistProfileId);
  } else {
    const { data: existingUnassigned } = await db
      .from("conversations")
      .select("*")
      .eq("edition_id", edition.id)
      .is("artist_profile_id", null)
      .eq("unassigned_email", fromEmail)
      .maybeSingle();

    if (existingUnassigned) {
      conv = existingUnassigned;
    } else {
      const { data: created, error } = await db
        .from("conversations")
        .insert({
          edition_id: edition.id,
          artist_profile_id: null,
          unassigned_email: fromEmail,
        })
        .select("*")
        .single();
      if (error || !created) {
        throw new BoHttpError(500, "Impossible de créer la conversation à classer.", "UNASSIGNED_CREATE_FAILED");
      }
      conv = created;
    }
  }

  const { data: msg, error: msgErr } = await db
    .from("messages")
    .insert({
      conversation_id: conv.id,
      author_person_id: person?.id ?? null,
      author_role: "artist",
      source: "email",
      subject,
      body: cleanedBody,
      external_email_url: externalEmailUrl,
      external_message_id: externalMessageId,
    })
    .select("*")
    .single();
  if (msgErr || !msg) throw new BoHttpError(500, "Impossible d'enregistrer l'e-mail.", "INBOUND_SAVE_FAILED");

  await db
    .from("conversations")
    .update({
      last_message_at: msg.created_at,
      unread_by_orga: Number(conv.unread_by_orga || 0) + 1,
    })
    .eq("id", conv.id);

  return res.status(200).json({
    ok: true,
    matched: Boolean(artistProfileId),
    conversationId: conv.id,
    message: msg,
  });
}
