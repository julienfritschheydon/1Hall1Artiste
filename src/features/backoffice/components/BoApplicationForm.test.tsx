import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BoApplicationForm } from "./BoApplicationForm";
import type { BoEditionPublic, BoPerson } from "../client/boClient";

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

const person: BoPerson = {
  id: "p-1",
  email: "julie.carre@exemple.fr",
  full_name: "Julie Carré",
  phone: "06 12 34 56 78",
  roles: ["artist"],
  preferred_channel: "push",
};

const edition: BoEditionPublic = {
  id: "ed-2027",
  year: 2027,
  label: "Édition 2027",
  status: "open",
  applications_open_at: null,
  applications_close_at: "2027-02-28T23:59:59+01:00",
  results_announcement_at: null,
  festival_day1_date: "2027-09-19",
  festival_day2_date: "2027-09-20",
};

describe("L1.3 — BoApplicationForm (3 étapes + brouillon)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
  });

  it("parcourt les 3 étapes pour un nouveau participant et soumet la candidature", async () => {
    const mockedFetch = vi.mocked(apiFetch);
    const savedBodies: Array<Record<string, unknown>> = [];

    mockedFetch.mockImplementation(async (path, init) => {
      if (path.includes("action=application-save")) {
        const parsed = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
        savedBodies.push(parsed);
        return jsonResponse({
          ok: true,
          profileId: "ap-new",
          application: {
            id: "app-1",
            edition_id: "ed-2027",
            artist_profile_id: "ap-new",
            status: parsed.mode === "submit" ? "submitted" : "draft",
            proposition_type: parsed.propositionType,
            discipline: parsed.discipline,
            days_mode: parsed.daysMode,
            night_storage_needed: parsed.nightStorageNeeded,
            submitted_at: parsed.mode === "submit" ? "2027-02-04T10:00:00Z" : null,
            updated_at: "2027-02-04T10:00:00Z",
          },
        });
      }
      return jsonResponse({}, 404);
    });

    const onSubmitted = vi.fn();
    render(
      <BoApplicationForm
        person={person}
        edition={edition}
        profileId={null}
        initialStep={1}
        onBackToProfiles={vi.fn()}
        onSubmitted={onSubmitted}
      />
    );

    // Étape 1
    expect(screen.getByText("Étape 1 sur 3")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Nom affiché dans le programme/i), {
      target: { value: "Julie Carré" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Suivant : votre travail" }));

    // Étape 2 (nouveau)
    expect(await screen.findByText("Étape 2 sur 3")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Présentation pour le programme/i), {
      target: { value: "Graveuse sur la Loire." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Mural" }));
    fireEvent.click(screen.getByRole("button", { name: "Suivant" }));

    // Étape 3 (disponibilités + stockage de nuit)
    expect(await screen.findByText("Étape 3 sur 3")).toBeInTheDocument();
    expect(screen.getByText(/ne sont pas surveillées/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Avez besoin d'un stockage" }));
    fireEvent.change(screen.getByLabelText(/Quoi, et quelle taille environ/i), {
      target: { value: "8 estampes encadrées" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));

    await waitFor(() => {
      expect(onSubmitted).toHaveBeenCalledTimes(1);
    });
    expect(savedBodies[0].mode).toBe("draft");
    expect(savedBodies[savedBodies.length - 1].mode).toBe("submit");
    expect(savedBodies[savedBodies.length - 1].nightStorageNeeded).toBe(true);
    expect(savedBodies[savedBodies.length - 1].nightStorageDetails).toBe("8 estampes encadrées");
  });

  it("affiche le bloc Repris de 2026 en mode habitué avec édition à la demande", async () => {
    const mockedFetch = vi.mocked(apiFetch);
    mockedFetch.mockImplementation(async (path) => {
      if (path.includes("action=application-get")) {
        return jsonResponse({
          edition,
          profile: {
            id: "ap-claire",
            slug: "claire-mahe",
            display_name: "Claire Mahé",
            proposition_type: "Exposition",
            discipline: "Peinture",
            presentation: "Peintre nantaise autour de l'île Feydeau.",
            photo_path: null,
            photo_credit: "",
            website: "https://clairemahe-peinture.fr",
            instagram: "@claire.mahe.peinture",
            facebook: "",
            past_editions: [2026],
          },
          application: null,
        });
      }
      return jsonResponse({}, 404);
    });

    render(
      <BoApplicationForm
        person={person}
        edition={edition}
        profileId="ap-claire"
        initialStep={2}
        onBackToProfiles={vi.fn()}
        onSubmitted={vi.fn()}
      />
    );

    expect(await screen.findByText("Repris de 2026")).toBeInTheDocument();
    expect(screen.getByText("Peintre nantaise autour de l'île Feydeau.")).toBeInTheDocument();
  });
});
