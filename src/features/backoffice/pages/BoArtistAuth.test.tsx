import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import BoArtistAuth from "./BoArtistAuth";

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

describe("L1.1 — BoArtistAuth (V4-Connexion & V4-Code)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("affiche V4-Connexion, adapte le texte Oui/Non et passe à V4-Code puis authentifié", async () => {
    const mockedFetch = vi.mocked(apiFetch);
    mockedFetch.mockImplementation(async (path) => {
      if (path.includes("action=auth-me")) {
        return jsonResponse({
          authenticated: false,
          edition: {
            id: "ed-2027",
            year: 2027,
            label: "Édition 2027",
            status: "open",
            applications_open_at: "2027-02-01T08:00:00+01:00",
            applications_close_at: "2027-02-28T23:59:59+01:00",
            results_announcement_at: null,
            festival_day1_date: "2027-09-19",
            festival_day2_date: "2027-09-20",
          },
        });
      }
      if (path.includes("action=auth-request-code")) {
        return jsonResponse({ ok: true, cooldownSeconds: 45, expiresInMinutes: 15 });
      }
      if (path.includes("action=auth-verify-code")) {
        return jsonResponse({
          ok: true,
          person: {
            id: "p-1",
            email: "claire.mahe@exemple.fr",
            full_name: "Claire Mahé",
            phone: "06 12 34 56 78",
            roles: ["artist"],
            preferred_channel: "push",
          },
          artistProfiles: [
            {
              id: "ap-1",
              slug: "claire-mahe",
              display_name: "Claire Mahé",
              proposition_type: "Exposition",
              discipline: "Peinture",
              presentation: "",
              photo_path: null,
              photo_credit: "",
              website: "",
              instagram: "",
              facebook: "",
              past_editions: [2026],
            },
          ],
          edition: null,
        });
      }
      return jsonResponse({ error: "Not mocked" }, 404);
    });

    render(<BoArtistAuth />);

    // Écran V4-Connexion
    expect(await screen.findByText("Bienvenue")).toBeInTheDocument();
    expect(screen.getByText(/28 février/i)).toBeInTheDocument();

    // Bascule Non, c'est la première fois
    fireEvent.click(screen.getByRole("button", { name: "Non, c'est la première fois" }));
    expect(screen.getByText(/créer votre compte/i)).toBeInTheDocument();

    // Retour Oui + saisie e-mail + soumission
    fireEvent.click(screen.getByRole("button", { name: "Oui" }));
    fireEvent.change(screen.getByLabelText("Votre e-mail"), {
      target: { value: "claire.mahe@exemple.fr" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Recevoir mon code" }));

    // Écran V4-Code
    expect(await screen.findByText("Entrez votre code")).toBeInTheDocument();
    expect(screen.getByText(/Renvoyer le code dans 45 s/i)).toBeInTheDocument();

    // Collage d'un code à 6 chiffres dans la première case → validation automatique
    fireEvent.change(screen.getByLabelText("Chiffre 1"), { target: { value: "482910" } });

    await waitFor(() => {
      expect(screen.getByText("Nous avons retrouvé votre fiche")).toBeInTheDocument();
    });
    expect(screen.getByText("Claire Mahé")).toBeInTheDocument();
  });

  it("permet d'envoyer une demande de récupération d'e-mail", async () => {
    const mockedFetch = vi.mocked(apiFetch);
    mockedFetch.mockImplementation(async (path) => {
      if (path.includes("action=auth-me")) {
        return jsonResponse({ authenticated: false, edition: null });
      }
      if (path.includes("action=auth-email-recovery")) {
        return jsonResponse({ ok: true, id: "rec-1" });
      }
      return jsonResponse({}, 404);
    });

    render(<BoArtistAuth />);
    expect(await screen.findByText("Bienvenue")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Je n'ai plus accès à cet e-mail" }));
    expect(screen.getByText("Changer d'adresse e-mail")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Votre nom d'artiste ou d'ensemble"), {
      target: { value: "Claire Mahé" },
    });
    fireEvent.change(screen.getByLabelText("Nouvel e-mail"), {
      target: { value: "claire.nouveau@exemple.fr" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Envoyer la demande" }));

    expect(await screen.findByText(/Votre demande est transmise/i)).toBeInTheDocument();
  });
});
