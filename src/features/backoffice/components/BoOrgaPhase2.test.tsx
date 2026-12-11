import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BoOrgaDeroule } from "./BoOrgaDeroule";
import { BoOrgaHome } from "./BoOrgaHome";

vi.mock("@/lib/apiClient", () => ({
  apiFetch: vi.fn(),
}));

import { apiFetch } from "@/lib/apiClient";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("L2.6 — BoOrgaDeroule (V4-Orga-Deroule)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("affiche les étapes, l'aperçu interpolé et permet d'envoyer un test", async () => {
    vi.mocked(apiFetch).mockImplementation(async (path) => {
      if (path.includes("action=orga-workflow-list")) {
        return jsonResponse({
          edition: { id: "ed-2027", year: 2027, label: "Édition 2027", status: "open" },
          steps: [
            {
              id: "st-1",
              code: "prep_j30",
              title: "Préparer l'installation",
              target_role: "artist",
              trigger_type: "date",
              trigger_date_field: "prep_j30_at",
              trigger_offset_days: 0,
              trigger_event: null,
              action_label: "Cocher les points tirés des contraintes du hall",
              action_route: "/artiste/preparer",
              reminder_after_days: 20,
              email_fallback_after_days: 3,
              alert_orga_after_days: 25,
              notification_template: "{prénom}, préparez votre installation au {lieu}.",
              active: true,
              sort_order: 6,
            },
          ],
        });
      }
      if (path.includes("action=orga-workflow-test")) {
        return jsonResponse({
          ok: true,
          preview: "Claire, préparez votre installation au 8 quai Turenne.",
          skipped: true,
        });
      }
      return jsonResponse({}, 404);
    });

    render(<BoOrgaDeroule />);

    expect(await screen.findByText("Préparer l'installation")).toBeInTheDocument();
    expect(
      screen.getByText("Claire, préparez votre installation au 8 quai Turenne.")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "M'envoyer un test" }));
    expect(await screen.findByText(/Test simulé en local/i)).toBeInTheDocument();
  });
});

describe("L2.7 — BoOrgaHome (V4-Orga-Accueil)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("affiche l'avancement, les retards et permet de relancer en un clic", async () => {
    vi.mocked(apiFetch).mockImplementation(async (path) => {
      if (path.includes("action=orga-home")) {
        return jsonResponse({
          edition: { id: "ed-2027", year: 2027, label: "Édition 2027", daysUntilFestival: 17 },
          currentStep: { id: "st-1", title: "Préparer l'installation", doneCount: 17, totalCount: 22 },
          overdueTasks: [
            {
              id: "task-1",
              personName: "Nina Vasseur",
              stepTitle: "Préparer l'installation",
              preferredChannel: "push",
              remindersSent: 1,
            },
          ],
          overdueTotal: 1,
          counts: {
            submittedApplications: 12,
            pendingConcertSlots: 2,
            unreadConversations: 0,
            pendingRecoveries: 0,
          },
          pendingRecoveries: [],
          upcomingSteps: [
            { id: "st-2", title: "Récap J-7", targetRole: "artist", whenLabel: "12 sept." },
          ],
        });
      }
      if (path.includes("action=orga-task-remind")) {
        return jsonResponse({ ok: true, mailOk: true });
      }
      return jsonResponse({}, 404);
    });

    render(<BoOrgaHome onNavigateTab={vi.fn()} onOpenLegacyAdmin={vi.fn()} />);

    expect(await screen.findByText("Où en est-on ?")).toBeInTheDocument();
    expect(screen.getByText("17 / 22")).toBeInTheDocument();
    expect(screen.getByText("Nina Vasseur")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Relancer" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Relancé" })).toBeDisabled();
    });
  });
});
