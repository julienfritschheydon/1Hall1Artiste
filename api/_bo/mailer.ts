// Client e-mail transactionnel Resend (API REST via fetch natif Node).
// Utilisé pour : codes OTP 6 chiffres, accusés/résultats, secours J+3 / sans smartphone,
// et envoi du bon de commande PDF à la Ville (L4.4).

export interface MailAttachment {
  filename: string;
  /** Contenu encodé en base64 */
  content: string;
}

export interface SendMailInput {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  attachments?: MailAttachment[];
}

export interface SendMailResult {
  ok: boolean;
  providerMessageId?: string;
  skipped?: boolean;
  error?: string;
}

const RESEND_API_URL = "https://api.resend.com/emails";
const DEFAULT_FROM = "1 Hall 1 Artiste <collectif@1hall1artiste.fr>";

export async function sendTransactionalEmail(input: SendMailInput): Promise<SendMailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL || DEFAULT_FROM;

  if (!apiKey) {
    // En dev local sans clé Resend, on loggue proprement sans crasher pour permettre les tests manuels.
    if (process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
      console.info("[bo:mailer] DEV sans RESEND_API_KEY — e-mail simulé:", {
        to: input.to,
        subject: input.subject,
        text: input.text,
      });
      return { ok: true, skipped: true };
    }
    return { ok: false, error: "RESEND_API_KEY non configuré" };
  }

  const body: Record<string, unknown> = {
    from,
    to: Array.isArray(input.to) ? input.to : [input.to],
    subject: input.subject,
    html: input.html,
  };
  const replyTo = input.replyTo || process.env.RESEND_REPLY_TO_EMAIL || "";
  if (input.text) body.text = input.text;
  if (replyTo) body.reply_to = replyTo;
  if (input.attachments && input.attachments.length > 0) {
    body.attachments = input.attachments;
  }

  try {
    const res = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) {
      return { ok: false, error: data.message || `Resend HTTP ${res.status}` };
    }
    return { ok: true, providerMessageId: data.id };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erreur réseau Resend",
    };
  }
}
