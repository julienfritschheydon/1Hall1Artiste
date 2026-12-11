// L2.1 & L2.2 — Moteur de déroulé (workflow_steps -> tasks -> notifications).
//
// Invariants (PLAN-2027 §2 & L2.1) :
// - Règles 100% déterministes (pas d'IA).
// - Une relance ne part QUE si la tâche n'est pas faite (`todo` / `overdue`).
// - Idempotent : peut tourner chaque heure sans jamais créer de doublon.

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createHash, timingSafeEqual } from "crypto";
import { writeAuditLog } from "./audit.js";
import { getSupabaseAdmin } from "./db.js";
import { sendTransactionalEmail } from "./mailer.js";
import { BoHttpError, type PreferredChannel } from "./types.js";

export interface TemplateVars {
  prenom?: string;
  lieu?: string;
  materiel?: string;
  referent?: string;
  date?: string;
}

export interface WorkflowStepRule {
  id: string;
  code: string;
  title: string;
  target_role: "artist" | "referent" | "orga";
  trigger_type: "date" | "event";
  trigger_date_field: string | null;
  trigger_offset_days: number;
  trigger_event: string | null;
  action_route: string;
  reminder_after_days: number | null;
  email_fallback_after_days: number | null;
  alert_orga_after_days: number | null;
  notification_template: string;
  active: boolean;
}

export interface TaskEvaluationInput {
  status: "todo" | "done" | "overdue" | "skipped";
  created_at: string;
  due_at: string | null;
  reminders_sent: number;
  last_reminded_at: string | null;
  email_fallback_sent_at: string | null;
  orga_alerted_at: string | null;
}

export interface TaskEvaluationDecision {
  shouldRemind: boolean;
  channel: "push" | "email" | null;
  shouldEmailFallback: boolean;
  shouldAlertOrga: boolean;
  markOverdue: boolean;
}

const DAY_MS = 86_400_000;

/**
 * Interpole les variables `{prénom}`, `{lieu}`, `{matériel}`, `{référent}`, `{date}`
 * dans un texte de notification du déroulé.
 */
export function renderNotificationTemplate(template: string, vars: TemplateVars): string {
  return String(template || "")
    .replace(/\{prénom\}/gi, vars.prenom || "Bonjour")
    .replace(/\{lieu\}/gi, vars.lieu || "votre lieu")
    .replace(/\{matériel\}/gi, vars.materiel || "votre matériel")
    .replace(/\{référent\}/gi, vars.referent || "votre référent·e")
    .replace(/\{date\}/gi, vars.date || "");
}

/**
 * Calcule la date/heure de déclenchement d'une étape par date à partir de l'édition.
 * Retourne `null` si le champ de date n'est pas renseigné sur l'édition.
 */
export function computeStepTriggerDate(
  edition: Record<string, unknown>,
  step: Pick<WorkflowStepRule, "trigger_type" | "trigger_date_field" | "trigger_offset_days">
): Date | null {
  if (step.trigger_type !== "date" || !step.trigger_date_field) return null;
  const raw = edition[step.trigger_date_field];
  if (typeof raw !== "string" || !raw) return null;

  // Date seule (YYYY-MM-DD) → 08:00 UTC (~09:00-10:00 Paris)
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T08:00:00Z` : raw;
  const base = new Date(iso);
  if (isNaN(base.getTime())) return null;

  const offsetMs = (Number(step.trigger_offset_days) || 0) * DAY_MS;
  return new Date(base.getTime() + offsetMs);
}

/**
 * Évalue de façon pure et déterministe ce qui doit partir pour une tâche à l'instant `now`.
 */
export function evaluateTaskReminder(
  task: TaskEvaluationInput,
  step: Pick<
    WorkflowStepRule,
    "reminder_after_days" | "email_fallback_after_days" | "alert_orga_after_days"
  >,
  now: Date,
  hasPushSubscription: boolean,
  preferredChannel: PreferredChannel
): TaskEvaluationDecision {
  // Invariant absolu : jamais de relance si la tâche est faite ou ignorée
  if (task.status === "done" || task.status === "skipped") {
    return {
      shouldRemind: false,
      channel: null,
      shouldEmailFallback: false,
      shouldAlertOrga: false,
      markOverdue: false,
    };
  }

  const createdMs = new Date(task.created_at).getTime();
  const ageDays = (now.getTime() - createdMs) / DAY_MS;
  const duePassed = Boolean(task.due_at && now.getTime() > new Date(task.due_at).getTime());

  // 1. Relance programmée (une seule relance auto si reminders_sent === 0 et seuil atteint)
  const shouldRemind =
    step.reminder_after_days !== null &&
    step.reminder_after_days >= 0 &&
    task.reminders_sent === 0 &&
    ageDays >= step.reminder_after_days;

  const preferEmail = preferredChannel === "email" || !hasPushSubscription;
  const channel: "push" | "email" | null = shouldRemind ? (preferEmail ? "email" : "push") : null;

  // 2. E-mail de secours si la tâche attend depuis `email_fallback_after_days`
  //    (et qu'on n'envoie pas déjà un e-mail via shouldRemind au même tick)
  const shouldEmailFallback =
    !task.email_fallback_sent_at &&
    channel !== "email" &&
    step.email_fallback_after_days !== null &&
    step.email_fallback_after_days >= 0 &&
    ageDays >= step.email_fallback_after_days;

  // 3. Alerte à l'orga après `alert_orga_after_days` (une seule fois)
  const shouldAlertOrga =
    !task.orga_alerted_at &&
    step.alert_orga_after_days !== null &&
    step.alert_orga_after_days >= 0 &&
    ageDays >= step.alert_orga_after_days;

  const markOverdue = task.status === "todo" && (duePassed || shouldRemind || shouldAlertOrga);

  return {
    shouldRemind,
    channel,
    shouldEmailFallback,
    shouldAlertOrga,
    markOverdue,
  };
}

function checkCronSecret(req: VercelRequest): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected) return false;
  const auth = String(req.headers.authorization || "");
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return false;
  const a = createHash("sha256").update(token).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * Crée (idempotent) une tâche liée à une étape événementielle (`application_submitted`,
 * `placement_proposed`, `concert_retained`, `order_frozen`).
 */
export async function triggerWorkflowEvent(params: {
  editionId: string;
  eventName: string;
  personId: string;
  applicationId?: string | null;
  venueId?: string | null;
  dueAt?: string | null;
}): Promise<boolean> {
  const db = getSupabaseAdmin();
  const { data: step } = await db
    .from("workflow_steps")
    .select("id")
    .eq("edition_id", params.editionId)
    .eq("trigger_type", "event")
    .eq("trigger_event", params.eventName)
    .eq("active", true)
    .maybeSingle();

  if (!step) return false;

  const { error } = await db.from("tasks").upsert(
    {
      workflow_step_id: step.id,
      edition_id: params.editionId,
      person_id: params.personId,
      application_id: params.applicationId ?? null,
      venue_id: params.venueId ?? null,
      status: "todo",
      due_at: params.dueAt ?? null,
    },
    {
      onConflict: "workflow_step_id,person_id,application_id,venue_id",
      ignoreDuplicates: true,
    }
  );

  return !error;
}

/**
 * Exécution horaire idempotente du moteur de déroulé (`L2.1`).
 */
export async function runWorkflowTick(now = new Date()): Promise<{
  editionYear: number | null;
  tasksCreated: number;
  remindersSent: number;
  emailFallbacksSent: number;
  orgaAlertsSent: number;
}> {
  const db = getSupabaseAdmin();
  const { data: edition } = await db
    .from("editions")
    .select("*")
    .neq("status", "archived")
    .order("year", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!edition) {
    return {
      editionYear: null,
      tasksCreated: 0,
      remindersSent: 0,
      emailFallbacksSent: 0,
      orgaAlertsSent: 0,
    };
  }

  const { data: steps } = await db
    .from("workflow_steps")
    .select("*")
    .eq("edition_id", edition.id)
    .eq("active", true)
    .order("sort_order", { ascending: true });

  const activeSteps = (steps ?? []) as WorkflowStepRule[];
  const stepById = new Map(activeSteps.map((s) => [s.id, s]));

  let tasksCreated = 0;

  // Phase A : instancier les tâches des étapes par date dont l'échéance de départ est atteinte
  for (const step of activeSteps) {
    if (step.trigger_type !== "date") continue;
    const triggerAt = computeStepTriggerDate(edition as Record<string, unknown>, step);
    if (!triggerAt || triggerAt.getTime() > now.getTime()) continue;

    if (step.target_role === "artist") {
      const { data: retainedApps } = await db
        .from("applications")
        .select("id, submitted_by_person_id")
        .eq("edition_id", edition.id)
        .eq("status", "retained")
        .not("submitted_by_person_id", "is", null);

      for (const app of retainedApps ?? []) {
        const { error, count } = await db
          .from("tasks")
          .upsert(
            {
              workflow_step_id: step.id,
              edition_id: edition.id,
              person_id: app.submitted_by_person_id,
              application_id: app.id,
              venue_id: null,
              status: "todo",
            },
            {
              onConflict: "workflow_step_id,person_id,application_id,venue_id",
              ignoreDuplicates: true,
              count: "exact",
            }
          );
        if (!error && count) tasksCreated += count;
      }
    } else if (step.target_role === "referent") {
      const { data: venues } = await db
        .from("venues")
        .select("id, referent_person_id")
        .eq("active", true)
        .not("referent_person_id", "is", null);

      for (const venue of venues ?? []) {
        const { error, count } = await db
          .from("tasks")
          .upsert(
            {
              workflow_step_id: step.id,
              edition_id: edition.id,
              person_id: venue.referent_person_id,
              application_id: null,
              venue_id: venue.id,
              status: "todo",
            },
            {
              onConflict: "workflow_step_id,person_id,application_id,venue_id",
              ignoreDuplicates: true,
              count: "exact",
            }
          );
        if (!error && count) tasksCreated += count;
      }
    } else if (step.target_role === "orga") {
      const { data: orgas } = await db
        .from("people")
        .select("id")
        .contains("roles", ["orga"]);

      for (const orga of orgas ?? []) {
        const { error, count } = await db
          .from("tasks")
          .upsert(
            {
              workflow_step_id: step.id,
              edition_id: edition.id,
              person_id: orga.id,
              application_id: null,
              venue_id: null,
              status: "todo",
            },
            {
              onConflict: "workflow_step_id,person_id,application_id,venue_id",
              ignoreDuplicates: true,
              count: "exact",
            }
          );
        if (!error && count) tasksCreated += count;
      }
    }
  }

  // Phase B : évaluer les tâches ouvertes (`todo` / `overdue`) pour relances, secours e-mail & alertes orga
  const { data: openTasks } = await db
    .from("tasks")
    .select(
      "id, workflow_step_id, person_id, status, created_at, due_at, reminders_sent, last_reminded_at, email_fallback_sent_at, orga_alerted_at"
    )
    .eq("edition_id", edition.id)
    .in("status", ["todo", "overdue"]);

  let remindersSent = 0;
  let emailFallbacksSent = 0;
  let orgaAlertsSent = 0;

  if (openTasks && openTasks.length > 0) {
    const personIds = Array.from(new Set(openTasks.map((t) => String(t.person_id))));
    const [{ data: people }, { data: subs }] = await Promise.all([
      db.from("people").select("id, email, full_name, preferred_channel").in("id", personIds),
      db.from("push_subscriptions").select("person_id").in("person_id", personIds),
    ]);

    const personMap = new Map((people ?? []).map((p) => [String(p.id), p]));
    const pushSet = new Set((subs ?? []).map((s) => String(s.person_id)));

    const siteUrl = process.env.PUBLIC_SITE_URL || "https://www.1hall1artiste.fr";
    const nowIso = now.toISOString();

    for (const task of openTasks) {
      const step = stepById.get(String(task.workflow_step_id));
      const person = personMap.get(String(task.person_id));
      if (!step || !person) continue;

      const decision = evaluateTaskReminder(
        task as TaskEvaluationInput,
        step,
        now,
        pushSet.has(String(person.id)),
        (person.preferred_channel as PreferredChannel) || "push"
      );

      const firstName = String(person.full_name || "").trim().split(/\s+/)[0] || "Bonjour";
      const textBody = renderNotificationTemplate(step.notification_template, {
        prenom: firstName,
      });
      const actionUrl = `${siteUrl}/#${step.action_route || "/artiste"}`;
      const patch: Record<string, unknown> = {};

      if (decision.shouldRemind && decision.channel) {
        if (decision.channel === "email") {
          const mail = await sendTransactionalEmail({
            to: person.email,
            subject: `Rappel — ${step.title} · 1 Hall 1 Artiste`,
            text: `${textBody}\n\nAccéder à votre espace : ${actionUrl}`,
            html: `<p>${textBody}</p><p><a href="${actionUrl}">Ouvrir mon espace</a></p>`,
          });
          await db.from("notifications").insert({
            person_id: person.id,
            task_id: task.id,
            channel: "email",
            status: mail.ok ? "sent" : "failed",
            subject: step.title,
            body: textBody,
            action_url: step.action_route,
            provider_message_id: mail.providerMessageId ?? null,
            error_message: mail.error ?? null,
            sent_at: mail.ok ? nowIso : null,
          });
        } else {
          // File push enregistrée (l'envoi Web Push sera complété en L2.3)
          await db.from("notifications").insert({
            person_id: person.id,
            task_id: task.id,
            channel: "push",
            status: "queued",
            subject: step.title,
            body: textBody,
            action_url: step.action_route,
          });
        }
        patch.reminders_sent = Number(task.reminders_sent || 0) + 1;
        patch.last_reminded_at = nowIso;
        remindersSent += 1;
      }

      if (decision.shouldEmailFallback) {
        const mail = await sendTransactionalEmail({
          to: person.email,
          subject: `${step.title} — 1 Hall 1 Artiste`,
          text: `${textBody}\n\nAccéder à votre espace : ${actionUrl}`,
          html: `<p>${textBody}</p><p><a href="${actionUrl}">Ouvrir mon espace</a></p>`,
        });
        await db.from("notifications").insert({
          person_id: person.id,
          task_id: task.id,
          channel: "email",
          status: mail.ok ? "sent" : "failed",
          subject: step.title,
          body: textBody,
          action_url: step.action_route,
          provider_message_id: mail.providerMessageId ?? null,
          error_message: mail.error ?? null,
          sent_at: mail.ok ? nowIso : null,
        });
        patch.email_fallback_sent_at = nowIso;
        emailFallbacksSent += 1;
      }

      if (decision.shouldAlertOrga) {
        const orgaEmail = process.env.ORGA_ALERT_EMAIL;
        if (orgaEmail) {
          await sendTransactionalEmail({
            to: orgaEmail,
            subject: `En retard : ${person.full_name || person.email} — ${step.title}`,
            text: `Tâche non effectuée malgré la relance : ${step.title} pour ${person.full_name || person.email}.`,
            html: `<p>Tâche non effectuée malgré la relance : <strong>${step.title}</strong> pour ${person.full_name || person.email}.</p>`,
          });
        }
        patch.orga_alerted_at = nowIso;
        orgaAlertsSent += 1;
      }

      if (decision.markOverdue) {
        patch.status = "overdue";
      }

      if (Object.keys(patch).length > 0) {
        await db.from("tasks").update(patch).eq("id", task.id);
      }
    }
  }

  await writeAuditLog({
    actorPersonId: null,
    action: "workflow.cron_tick",
    entityType: "editions",
    entityId: String(edition.id),
    payload: { tasksCreated, remindersSent, emailFallbacksSent, orgaAlertsSent },
  });

  return {
    editionYear: Number(edition.year),
    tasksCreated,
    remindersSent,
    emailFallbacksSent,
    orgaAlertsSent,
  };
}

export async function handleCronTick(req: VercelRequest, res: VercelResponse) {
  if (!checkCronSecret(req)) {
    throw new BoHttpError(401, "CRON_SECRET invalide ou manquant.", "UNAUTHORIZED_CRON");
  }
  const summary = await runWorkflowTick(new Date());
  return res.status(200).json({ ok: true, ...summary });
}
