// Handlers serveur pour les écrans d'accueil & déroulé (Phase 2 : L2.5, L2.6, L2.7).

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { clientIp } from "../_admin.js";
import { writeAuditLog } from "./audit.js";
import { resolveAuthContext } from "./auth.js";
import { getSupabaseAdmin } from "./db.js";
import { sendTransactionalEmail } from "./mailer.js";
import { requireArtistProfileAccess, requireAuth, requireRole } from "./permissions.js";
import { BoHttpError } from "./types.js";
import { computeStepTriggerDate, renderNotificationTemplate } from "./workflowEngine.js";

function formatDays(mode: string | null | undefined): string {
  if (mode === "sat") return "Samedi";
  if (mode === "sun") return "Dimanche";
  if (mode === "both") return "Samedi et dimanche";
  return "À préciser";
}

function formatEquipmentSummary(
  items: Record<string, number> | null | undefined,
  mode?: string | null
): string {
  if (mode === "none") return "Aucun matériel de la Ville";
  if (!items || typeof items !== "object") return "À commander";
  const labels: Record<string, [string, string]> = {
    table: ["table", "tables"],
    chaise: ["chaise", "chaises"],
    banc: ["banc", "bancs"],
    grille: ["grille", "grilles"],
    paravent: ["paravent", "paravents"],
    vitrine: ["vitrine", "vitrines"],
    stand: ["stand", "stands"],
  };
  const parts: string[] = [];
  for (const [code, qty] of Object.entries(items)) {
    const n = Number(qty) || 0;
    if (n <= 0) continue;
    const pair = labels[code];
    parts.push(pair ? `${n} ${n > 1 ? pair[1] : pair[0]}` : `${n} ${code}`);
  }
  return parts.length > 0 ? parts.join(" · ") : "À commander";
}

export async function handleArtistHome(req: VercelRequest, res: VercelResponse) {
  const ctx = requireAuth(await resolveAuthContext(req));
  const requestedProfileId = String(
    Array.isArray(req.query.profileId) ? req.query.profileId[0] : req.query.profileId || ""
  ).trim();
  const profileId = requestedProfileId || ctx.artistProfileIds[0] || "";

  if (!profileId) {
    throw new BoHttpError(404, "Aucune fiche artiste rattachée à ce compte.", "NO_PROFILE");
  }
  requireArtistProfileAccess(ctx, profileId);

  const db = getSupabaseAdmin();
  const { data: edition } = await db
    .from("editions")
    .select(
      "id, year, label, status, applications_close_at, equipment_close_at, prep_j30_at, festival_day1_date, festival_day2_date"
    )
    .neq("status", "archived")
    .order("year", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!edition) {
    throw new BoHttpError(500, "Aucune édition active.", "EDITION_NOT_FOUND");
  }

  const [{ data: profile }, { data: application }, { data: pushSubs }] = await Promise.all([
    db
      .from("artist_profiles")
      .select("id, display_name, proposition_type, discipline")
      .eq("id", profileId)
      .single(),
    db
      .from("applications")
      .select("id, status, days_mode, submitted_at")
      .eq("edition_id", edition.id)
      .eq("artist_profile_id", profileId)
      .maybeSingle(),
    db.from("push_subscriptions").select("id").eq("person_id", ctx.person.id).limit(1),
  ]);

  let venueLabel = "En cours de placement";
  let neighbors: string[] = [];
  let referentName = "À définir";
  let equipmentLabel = "À commander";
  let checklistDone = 0;
  let checklistTotal = 0;

  let currentTask: {
    id: string;
    code: string;
    title: string;
    description: string;
    dueAt: string | null;
    actionRoute: string;
    progressDone?: number;
    progressTotal?: number;
  } | null = null;

  let timeline: Array<{
    code: string;
    label: string;
    state: "done" | "current" | "upcoming";
    dateLabel: string;
  }> = [];

  if (application) {
    const [{ data: placement }, { data: eqReq }, { data: checklist }, { data: tasks }, { data: steps }] =
      await Promise.all([
        db
          .from("placements")
          .select("id, venue_id, status, confirmed_at")
          .eq("application_id", application.id)
          .maybeSingle(),
        db
          .from("equipment_requests")
          .select("mode, requested_items, granted_items, submitted_at")
          .eq("application_id", application.id)
          .maybeSingle(),
        db
          .from("checklist_items")
          .select("id, checked")
          .eq("application_id", application.id),
        db
          .from("tasks")
          .select("id, workflow_step_id, status, due_at, completed_at")
          .eq("edition_id", edition.id)
          .eq("person_id", ctx.person.id)
          .or(`application_id.eq.${application.id},application_id.is.null`),
        db
          .from("workflow_steps")
          .select("id, code, title, action_label, action_route, sort_order")
          .eq("edition_id", edition.id)
          .eq("target_role", "artist")
          .eq("active", true)
          .order("sort_order", { ascending: true }),
      ]);

    if (placement?.venue_id) {
      const { data: venue } = await db
        .from("venues")
        .select("id, name, referent_person_id")
        .eq("id", placement.venue_id)
        .maybeSingle();

      if (venue) {
        const statusSuffix = placement.status === "confirmed" ? " · confirmé" : " · proposé";
        venueLabel = `${venue.name}${statusSuffix}`;

        if (venue.referent_person_id) {
          const { data: refPerson } = await db
            .from("people")
            .select("full_name")
            .eq("id", venue.referent_person_id)
            .maybeSingle();
          if (refPerson?.full_name) referentName = refPerson.full_name;
        }

        // Voisins dans le même lieu
        const { data: peerPlacements } = await db
          .from("placements")
          .select("application_id")
          .eq("venue_id", venue.id)
          .neq("application_id", application.id);

        const peerAppIds = (peerPlacements ?? []).map((p) => String(p.application_id));
        if (peerAppIds.length > 0) {
          const { data: peerApps } = await db
            .from("applications")
            .select("artist_profile_id")
            .in("id", peerAppIds);
          const peerProfileIds = (peerApps ?? []).map((a) => String(a.artist_profile_id));
          if (peerProfileIds.length > 0) {
            const { data: peerProfiles } = await db
              .from("artist_profiles")
              .select("display_name")
              .in("id", peerProfileIds);
            neighbors = (peerProfiles ?? []).map((p) => String(p.display_name));
          }
        }
      }
    }

    if (eqReq) {
      const sourceItems = (eqReq.granted_items ?? eqReq.requested_items) as Record<string, number> | null;
      equipmentLabel = formatEquipmentSummary(sourceItems, eqReq.mode);
    }

    checklistTotal = (checklist ?? []).length;
    checklistDone = (checklist ?? []).filter((c) => c.checked).length;

    const taskByStepId = new Map((tasks ?? []).map((t) => [String(t.workflow_step_id), t]));
    const artistSteps = steps ?? [];

    let foundCurrent = false;
    timeline = artistSteps.map((step) => {
      const task = taskByStepId.get(String(step.id));
      let state: "done" | "current" | "upcoming" = "upcoming";
      let dateLabel = "";

      if (step.code === "application_received" && application.submitted_at) {
        state = "done";
        dateLabel = new Date(application.submitted_at).toLocaleDateString("fr-FR", {
          day: "numeric",
          month: "short",
          timeZone: "Europe/Paris",
        });
      } else if (task?.status === "done") {
        state = "done";
        if (task.completed_at) {
          dateLabel = new Date(task.completed_at).toLocaleDateString("fr-FR", {
            day: "numeric",
            month: "short",
            timeZone: "Europe/Paris",
          });
        }
      } else if (!foundCurrent && task && (task.status === "todo" || task.status === "overdue")) {
        state = "current";
        foundCurrent = true;
        if (task.due_at) {
          dateLabel =
            "avant " +
            new Date(task.due_at).toLocaleDateString("fr-FR", {
              day: "numeric",
              month: "short",
              timeZone: "Europe/Paris",
            });
        }
        currentTask = {
          id: String(task.id),
          code: String(step.code),
          title: String(step.title),
          description: String(step.action_label || ""),
          dueAt: task.due_at ? String(task.due_at) : null,
          actionRoute: String(step.action_route || "/artiste"),
          ...(step.code === "prep_j30" && checklistTotal > 0
            ? { progressDone: checklistDone, progressTotal: checklistTotal }
            : {}),
        };
      }

      return {
        code: String(step.code),
        label: String(step.title),
        state,
        dateLabel,
      };
    });
  }

  const shouldPromptInstall = Boolean(
    application?.status === "retained" &&
      ctx.person.preferred_channel === "push" &&
      (!pushSubs || pushSubs.length === 0)
  );

  return res.status(200).json({
    edition,
    profile,
    applicationStatus: application?.status ?? null,
    shouldPromptInstall,
    currentTask,
    agreed: {
      venue: venueLabel,
      neighbors: neighbors.length > 0 ? neighbors.join(", ") : "À confirmer",
      days: formatDays(application?.days_mode),
      equipment: equipmentLabel,
      referent: referentName,
    },
    timeline,
  });
}

// =============================================================================
// L2.6 & L2.7 — Espace Orga : Accueil « Où en est-on ? » & Déroulé
// =============================================================================

async function getActiveEdition() {
  const db = getSupabaseAdmin();
  const { data: edition } = await db
    .from("editions")
    .select("*")
    .neq("status", "archived")
    .order("year", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!edition) {
    throw new BoHttpError(500, "Aucune édition active.", "EDITION_NOT_FOUND");
  }
  return edition;
}

export async function handleOrgaHome(req: VercelRequest, res: VercelResponse) {
  requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEdition();
  const db = getSupabaseAdmin();

  const [
    { data: steps },
    { data: tasks },
    { data: submittedApps },
    { data: pendingBookings },
    { data: unreadConvs },
    { data: pendingRecoveries },
  ] = await Promise.all([
    db
      .from("workflow_steps")
      .select("*")
      .eq("edition_id", edition.id)
      .order("sort_order", { ascending: true }),
    db
      .from("tasks")
      .select("id, workflow_step_id, person_id, status, reminders_sent, last_reminded_at, due_at, created_at")
      .eq("edition_id", edition.id),
    db
      .from("applications")
      .select("id")
      .eq("edition_id", edition.id)
      .eq("status", "submitted"),
    db
      .from("slot_bookings")
      .select("id")
      .eq("status", "chosen"),
    db
      .from("conversations")
      .select("id, artist_profile_id, unread_by_orga, last_message_at")
      .eq("edition_id", edition.id)
      .gt("unread_by_orga", 0)
      .order("last_message_at", { ascending: false })
      .limit(5),
    db
      .from("email_recovery_requests")
      .select("id, artist_name, old_email, new_email, created_at")
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const allSteps = steps ?? [];
  const allTasks = tasks ?? [];
  const stepById = new Map(allSteps.map((s) => [String(s.id), s]));

  // Étape en cours : dernière étape ayant des tâches créées (ou la 1re étape active)
  const stepsWithTasks = allSteps.filter((s) =>
    allTasks.some((t) => String(t.workflow_step_id) === String(s.id))
  );
  const activeStep = stepsWithTasks[stepsWithTasks.length - 1] ?? allSteps[0] ?? null;
  const activeStepTasks = activeStep
    ? allTasks.filter((t) => String(t.workflow_step_id) === String(activeStep.id))
    : [];

  // Tâches en retard
  const overdueRaw = allTasks.filter((t) => t.status === "overdue");
  const overduePersonIds = Array.from(new Set(overdueRaw.map((t) => String(t.person_id))));
  let personById = new Map<string, { full_name: string; email: string; preferred_channel: string }>();
  if (overduePersonIds.length > 0) {
    const { data: people } = await db
      .from("people")
      .select("id, full_name, email, preferred_channel")
      .in("id", overduePersonIds);
    personById = new Map(
      (people ?? []).map((p) => [
        String(p.id),
        {
          full_name: String(p.full_name || p.email),
          email: String(p.email),
          preferred_channel: String(p.preferred_channel || "push"),
        },
      ])
    );
  }

  const overdueTasks = overdueRaw.slice(0, 10).map((t) => {
    const p = personById.get(String(t.person_id));
    const st = stepById.get(String(t.workflow_step_id));
    return {
      id: String(t.id),
      personName: p?.full_name || "Artiste",
      stepTitle: String(st?.title || "Étape"),
      preferredChannel: p?.preferred_channel || "push",
      remindersSent: Number(t.reminders_sent || 0),
    };
  });

  // Prochaines étapes automatiques (trigger_type = 'date' dans le futur)
  const now = new Date();
  const upcomingSteps = allSteps
    .filter((s) => s.active && s.trigger_type === "date")
    .map((s) => {
      const dt = computeStepTriggerDate(edition as Record<string, unknown>, s);
      return { step: s, triggerDate: dt };
    })
    .filter((x): x is { step: (typeof allSteps)[number]; triggerDate: Date } =>
      Boolean(x.triggerDate && x.triggerDate.getTime() >= now.getTime())
    )
    .sort((a, b) => a.triggerDate.getTime() - b.triggerDate.getTime())
    .slice(0, 4)
    .map(({ step, triggerDate }) => ({
      id: String(step.id),
      title: String(step.title),
      targetRole: String(step.target_role),
      whenLabel: triggerDate.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "short",
        timeZone: "Europe/Paris",
      }),
    }));

  const daysUntilFestival = edition.festival_day1_date
    ? Math.ceil((new Date(`${edition.festival_day1_date}T00:00:00Z`).getTime() - now.getTime()) / 86_400_000)
    : null;

  return res.status(200).json({
    edition: {
      id: edition.id,
      year: edition.year,
      label: edition.label,
      daysUntilFestival,
    },
    currentStep: activeStep
      ? {
          id: String(activeStep.id),
          title: String(activeStep.title),
          doneCount: activeStepTasks.filter((t) => t.status === "done").length,
          totalCount: activeStepTasks.length,
        }
      : null,
    overdueTasks,
    overdueTotal: overdueRaw.length,
    counts: {
      submittedApplications: (submittedApps ?? []).length,
      pendingConcertSlots: (pendingBookings ?? []).length,
      unreadConversations: (unreadConvs ?? []).length,
      pendingRecoveries: (pendingRecoveries ?? []).length,
    },
    pendingRecoveries: pendingRecoveries ?? [],
    upcomingSteps,
  });
}

export async function handleOrgaTaskRemind(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const body = (req.body || {}) as Record<string, unknown>;
  const taskId = String(body.taskId || "").trim();
  if (!taskId) {
    throw new BoHttpError(400, "taskId requis.", "MISSING_TASK_ID");
  }

  const db = getSupabaseAdmin();
  const { data: task } = await db
    .from("tasks")
    .select("id, workflow_step_id, person_id, reminders_sent")
    .eq("id", taskId)
    .maybeSingle();

  if (!task) {
    throw new BoHttpError(404, "Tâche introuvable.", "TASK_NOT_FOUND");
  }

  const [{ data: person }, { data: step }] = await Promise.all([
    db.from("people").select("id, email, full_name").eq("id", task.person_id).maybeSingle(),
    db.from("workflow_steps").select("title, notification_template, action_route").eq("id", task.workflow_step_id).maybeSingle(),
  ]);

  if (!person || !step) {
    throw new BoHttpError(404, "Destinataire ou étape introuvable.", "TARGET_NOT_FOUND");
  }

  const firstName = String(person.full_name || "").trim().split(/\s+/)[0] || "Bonjour";
  const textBody = renderNotificationTemplate(String(step.notification_template || step.title), {
    prenom: firstName,
  });
  const siteUrl = process.env.PUBLIC_SITE_URL || "https://www.1hall1artiste.fr";
  const actionUrl = `${siteUrl}/#${step.action_route || "/artiste"}`;

  const mail = await sendTransactionalEmail({
    to: person.email,
    subject: `Rappel — ${step.title} · 1 Hall 1 Artiste`,
    text: `${textBody}\n\nOuvrir votre espace : ${actionUrl}`,
    html: `<p>${textBody}</p><p><a href="${actionUrl}">Ouvrir mon espace</a></p>`,
  });

  const nowIso = new Date().toISOString();
  await db
    .from("tasks")
    .update({
      reminders_sent: Number(task.reminders_sent || 0) + 1,
      last_reminded_at: nowIso,
    })
    .eq("id", task.id);

  await db.from("notifications").insert({
    person_id: person.id,
    task_id: task.id,
    channel: "email",
    status: mail.ok ? "sent" : "failed",
    subject: step.title,
    body: textBody,
    action_url: step.action_route || "/artiste",
    provider_message_id: mail.providerMessageId ?? null,
    error_message: mail.error ?? null,
    sent_at: mail.ok ? nowIso : null,
  });

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: "orga.task_manual_remind",
    entityType: "tasks",
    entityId: String(task.id),
    payload: { targetEmail: person.email, mailOk: mail.ok },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, mailOk: mail.ok });
}

export async function handleOrgaWorkflowList(req: VercelRequest, res: VercelResponse) {
  requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEdition();
  const db = getSupabaseAdmin();

  const { data: steps, error } = await db
    .from("workflow_steps")
    .select("*")
    .eq("edition_id", edition.id)
    .order("sort_order", { ascending: true });

  if (error) {
    throw new BoHttpError(500, "Impossible de charger le déroulé.", "WORKFLOW_LOAD_FAILED");
  }

  return res.status(200).json({ edition, steps: steps ?? [] });
}

export async function handleOrgaWorkflowSave(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const edition = await getActiveEdition();
  const body = (req.body || {}) as Record<string, unknown>;
  const db = getSupabaseAdmin();

  const id = body.id ? String(body.id).trim() : null;
  const title = String(body.title || "").trim().slice(0, 120);
  if (!title) {
    throw new BoHttpError(400, "Le titre de l'étape est requis.", "MISSING_TITLE");
  }

  const targetRole =
    body.target_role === "referent" || body.target_role === "orga" ? body.target_role : "artist";
  const actionLabel = String(body.action_label || "").trim().slice(0, 240);
  const notificationTemplate = String(body.notification_template || "").trim().slice(0, 500);
  const active = body.active !== false;
  const reminderAfterDays =
    body.reminder_after_days === null || body.reminder_after_days === "" || body.reminder_after_days === undefined
      ? null
      : Math.max(0, Math.min(90, Math.round(Number(body.reminder_after_days))));
  const emailFallbackAfterDays =
    body.email_fallback_after_days === null ||
    body.email_fallback_after_days === "" ||
    body.email_fallback_after_days === undefined
      ? null
      : Math.max(0, Math.min(90, Math.round(Number(body.email_fallback_after_days))));
  const alertOrgaAfterDays =
    body.alert_orga_after_days === null ||
    body.alert_orga_after_days === "" ||
    body.alert_orga_after_days === undefined
      ? null
      : Math.max(0, Math.min(90, Math.round(Number(body.alert_orga_after_days))));

  let savedStep: Record<string, unknown> | null = null;
  if (id) {
    const { data, error } = await db
      .from("workflow_steps")
      .update({
        title,
        target_role: targetRole,
        action_label: actionLabel,
        notification_template: notificationTemplate,
        reminder_after_days: reminderAfterDays,
        email_fallback_after_days: emailFallbackAfterDays,
        alert_orga_after_days: alertOrgaAfterDays,
        active,
      })
      .eq("id", id)
      .eq("edition_id", edition.id)
      .select("*")
      .single();

    if (error || !data) {
      throw new BoHttpError(500, "Impossible de mettre à jour l'étape.", "WORKFLOW_UPDATE_FAILED");
    }
    savedStep = data;
  } else {
    const code = `custom_${Date.now().toString(36)}`;
    const { data, error } = await db
      .from("workflow_steps")
      .insert({
        edition_id: edition.id,
        code,
        title,
        target_role: targetRole,
        trigger_type: "event",
        trigger_event: code,
        action_label: actionLabel,
        notification_template: notificationTemplate,
        reminder_after_days: reminderAfterDays,
        email_fallback_after_days: emailFallbackAfterDays,
        alert_orga_after_days: alertOrgaAfterDays,
        active,
        sort_order: 99,
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new BoHttpError(500, "Impossible d'ajouter l'étape.", "WORKFLOW_CREATE_FAILED");
    }
    savedStep = data;
  }

  await writeAuditLog({
    actorPersonId: ctx.person.id,
    action: id ? "orga.workflow_step_updated" : "orga.workflow_step_created",
    entityType: "workflow_steps",
    entityId: String(savedStep.id),
    payload: { title, active },
    ipAddress: clientIp(req),
  });

  return res.status(200).json({ ok: true, step: savedStep });
}

export async function handleOrgaWorkflowTest(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    throw new BoHttpError(405, "Méthode non autorisée", "METHOD_NOT_ALLOWED");
  }
  const ctx = requireRole(await resolveAuthContext(req), "orga");
  const body = (req.body || {}) as Record<string, unknown>;
  const stepId = String(body.stepId || "").trim();
  if (!stepId) {
    throw new BoHttpError(400, "stepId requis.", "MISSING_STEP_ID");
  }

  const db = getSupabaseAdmin();
  const { data: step } = await db
    .from("workflow_steps")
    .select("id, title, notification_template")
    .eq("id", stepId)
    .maybeSingle();

  if (!step) {
    throw new BoHttpError(404, "Étape introuvable.", "STEP_NOT_FOUND");
  }

  const preview = renderNotificationTemplate(String(step.notification_template || step.title), {
    prenom: ctx.person.full_name?.split(/\s+/)[0] || "Claire",
    lieu: "8 quai Turenne",
    materiel: "1 table · 2 chaises · 3 grilles",
    referent: "Hélène D.",
    date: "15 avril",
  });

  const mail = await sendTransactionalEmail({
    to: ctx.person.email,
    subject: `[Test déroulé] ${step.title}`,
    text: `Aperçu de la notification « ${step.title} » :\n\n${preview}`,
    html: `<p><strong>Aperçu de la notification « ${step.title} » :</strong></p><p>${preview}</p>`,
  });

  return res.status(200).json({ ok: mail.ok, preview, skipped: Boolean(mail.skipped) });
}
