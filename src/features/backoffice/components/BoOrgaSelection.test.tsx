import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BoOrgaSelection } from "./BoOrgaSelection";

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

describe("L3.1 — BoOrgaSelection (V4-Orga-Selection)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("affiche une fiche à la fois, permet de retenir avec note interne et d'annoncer les résultats", async () => {
    let status: "submitted" | "retained" = "submitted";
    let notifiedAt: string | null = null;

    vi.mocked(apiFetch).mockImplementation(async (path, init) => {
      if (path.includes("action=orga-selection-list")) {
        return jsonResponse({
          edition: { id: "ed-2027", year: 2027, label: "Édition 2027" },
          counts: {
            total: 1,
            toReview: status === "submitted" ? 1 : 0,
            retained: status === "retained" ? 1 : 0,
            maybe: 0,
            rejected: 0,
            unnotified: status === "retained" && !notifiedAt ? 1 : 0,
          },
          disciplineCounts: status === "retained" ? { Peinture: 1 } : {},
          candidates: [
            {
              id: "app-1",
              artist_profile_id: "ap-1",
              display_name: "Claire Mahé",
              contact_name: "Claire Mahé",
              contact_email: "claire.mahe@exemple.fr",
              contact_phone: "06 12 34 56 78",
              proposition_type: "Exposition",
              discipline: "Peinture",
              presentation: "Peintre nantaise.",
              photo_path: null,
              website: "https://clairemahe-peinture.fr",
              instagram: "@claire.mahe",
              facebook: "",
              past_editions: [2026],
              artwork_format: "40×50 cm",
              artwork_count: 12,
              dispositions: ["Mural"],
              desired_neighbor: "",
              days_mode: "both",
              night_storage_needed: false,
              night_storage_details: "",
              schedule_constraints: "",
              message_to_orga: "",
              status,
              internal_note: "",
              result_notified_at: notifiedAt,
              submitted_at: "2027-02-04T10:00:00Z",
            },
          ],
        });
      }
      if (path.includes("action=orga-selection-decide")) {
        const body = JSON.parse(String(init?.body || "{}")) as { status: "retained" };
        status = body.status;
        return jsonResponse({ ok: true });
      }
      if (path.includes("action=orga-selection-announce")) {
        notifiedAt = "2027-03-31T18:00:00Z";
        return jsonResponse({ ok: true, notifiedRetained: 1, notifiedRejected: 0, failed: 0 });
      }
      return jsonResponse({}, 404);
    });

    render(<BoOrgaSelection />);

    expect(await screen.findByText("Claire Mahé")).toBeInTheDocument();
    expect(screen.getByText("Venu en 2026")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Note pour l'équipe"), {
      target: { value: "Très bon dossier" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Retenir" }));

    expect(await screen.findByRole("button", { name: "Annoncer les résultats (1)" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Annoncer les résultats (1)" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmer l'envoi" }));

    await waitFor(() => {
      expect(screen.getByText(/Résultats annoncés : 1 retenu\(s\)/i)).toBeInTheDocument();
    });
  });
});
