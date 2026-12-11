import { describe, it, expect } from "vitest";
import {
  computeStepTriggerDate,
  evaluateTaskReminder,
  renderNotificationTemplate,
} from "../../../api/_bo/workflowEngine";

describe("L2.1 — Moteur de déroulé (api/_bo/workflowEngine)", () => {
  it("interpole les 5 variables dans les modèles de notification", () => {
    const out = renderNotificationTemplate(
      "{prénom}, préparez votre installation au {lieu} ({matériel}) avec {référent} avant le {date}.",
      {
        prenom: "Claire",
        lieu: "8 quai Turenne",
        materiel: "1 table · 3 grilles",
        referent: "Hélène D.",
        date: "9 septembre",
      }
    );
    expect(out).toBe(
      "Claire, préparez votre installation au 8 quai Turenne (1 table · 3 grilles) avec Hélène D. avant le 9 septembre."
    );
  });

  it("calcule les dates de déclenchement avec offset (ex. J-7 avant le festival)", () => {
    const edition = { festival_day1_date: "2027-09-19" };
    const dt = computeStepTriggerDate(edition, {
      trigger_type: "date",
      trigger_date_field: "festival_day1_date",
      trigger_offset_days: -7,
    });
    expect(dt?.toISOString().slice(0, 10)).toBe("2027-09-12");
  });

  it("n'envoie JAMAIS de relance, de secours e-mail ni d'alerte orga si la tâche est faite", () => {
    const now = new Date("2027-04-20T10:00:00Z");
    const step = {
      reminder_after_days: 7,
      email_fallback_after_days: 3,
      alert_orga_after_days: 10,
    };

    const doneDecision = evaluateTaskReminder(
      {
        status: "done",
        created_at: "2027-04-01T08:00:00Z",
        due_at: "2027-04-15T08:00:00Z",
        reminders_sent: 0,
        last_reminded_at: null,
        email_fallback_sent_at: null,
        orga_alerted_at: null,
      },
      step,
      now,
      true,
      "push"
    );

    expect(doneDecision.shouldRemind).toBe(false);
    expect(doneDecision.shouldEmailFallback).toBe(false);
    expect(doneDecision.shouldAlertOrga).toBe(false);
    expect(doneDecision.markOverdue).toBe(false);
  });

  it("déclenche secours e-mail à J+3, relance push à J+7, puis alerte orga à J+10 (idempotent)", () => {
    const step = {
      reminder_after_days: 7,
      email_fallback_after_days: 3,
      alert_orga_after_days: 10,
    };
    const baseTask = {
      status: "todo" as const,
      created_at: "2027-04-01T08:00:00Z",
      due_at: null,
      reminders_sent: 0,
      last_reminded_at: null,
      email_fallback_sent_at: null,
      orga_alerted_at: null,
    };

    // J+1 : rien ne part encore
    const d1 = evaluateTaskReminder(baseTask, step, new Date("2027-04-02T09:00:00Z"), true, "push");
    expect(d1.shouldRemind).toBe(false);
    expect(d1.shouldEmailFallback).toBe(false);

    // J+3 : secours e-mail uniquement
    const d3 = evaluateTaskReminder(baseTask, step, new Date("2027-04-04T09:00:00Z"), true, "push");
    expect(d3.shouldRemind).toBe(false);
    expect(d3.shouldEmailFallback).toBe(true);

    // J+7 (avec secours déjà parti) : relance push + passage en overdue
    const d7 = evaluateTaskReminder(
      { ...baseTask, email_fallback_sent_at: "2027-04-04T09:00:00Z" },
      step,
      new Date("2027-04-08T09:00:00Z"),
      true,
      "push"
    );
    expect(d7.shouldRemind).toBe(true);
    expect(d7.channel).toBe("push");
    expect(d7.shouldEmailFallback).toBe(false);
    expect(d7.markOverdue).toBe(true);

    // J+7 sans abonnement push (ou choix e-mail) → relance par e-mail
    const d7Email = evaluateTaskReminder(baseTask, step, new Date("2027-04-08T09:00:00Z"), false, "push");
    expect(d7Email.shouldRemind).toBe(true);
    expect(d7Email.channel).toBe("email");
    expect(d7Email.shouldEmailFallback).toBe(false); // pas de double e-mail au même tick

    // J+10 (relance déjà envoyée) : alerte orga unique
    const d10 = evaluateTaskReminder(
      {
        ...baseTask,
        status: "overdue",
        reminders_sent: 1,
        email_fallback_sent_at: "2027-04-04T09:00:00Z",
      },
      step,
      new Date("2027-04-11T09:00:00Z"),
      true,
      "push"
    );
    expect(d10.shouldRemind).toBe(false);
    expect(d10.shouldAlertOrga).toBe(true);

    // Idempotence après alerte orga envoyée
    const d11 = evaluateTaskReminder(
      {
        ...baseTask,
        status: "overdue",
        reminders_sent: 1,
        email_fallback_sent_at: "2027-04-04T09:00:00Z",
        orga_alerted_at: "2027-04-11T09:00:00Z",
      },
      step,
      new Date("2027-04-12T09:00:00Z"),
      true,
      "push"
    );
    expect(d11.shouldAlertOrga).toBe(false);
  });
});
