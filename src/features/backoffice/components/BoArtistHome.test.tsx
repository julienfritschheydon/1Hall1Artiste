import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BoArtistHome } from "./BoArtistHome";
import type { BoArtistProfileSummary, BoPerson } from "../client/boClient";

vi.mock("@/lib/apiClient", () => ({
  apiFetch: vi.fn(),
}));

import { apiFetch } from "@/lib/apiClient";

const person: BoPerson = {
  id: "p-1",
  email: "claire.mahe@exemple.fr",
  full_name: "Claire Mahé",
  phone: "06 12 34 56 78",
  roles: ["artist"],
  preferred_channel: "push",
};

const profiles: BoArtistProfileSummary[] = [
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
];

describe("L2.5 — BoArtistHome (V4-Accueil)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("affiche la tâche du moment, ce qui est convenu, le déroulé et les 3 onglets", async () => {
    vi.mocked(apiFetch).mockImplementation(async (path) => {
      if (path.includes("action=artist-venue-get")) {
        return new Response(
          JSON.stringify({
            placement: { id: "pl-1", venue_id: "v-1", venue_zone_id: null, status: "confirmed" },
            venue: { id: "v-1", name: "8 quai Turenne", address: "", notes: "" },
            zone: null,
            facts: [],
            referent: { id: "p-ref", full_name: "Hélène D.", email: "helene.d@exemple.fr", phone: "" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          edition: { id: "ed-2027", year: 2027, label: "Édition 2027", status: "planning" },
          profile: { id: "ap-1", display_name: "Claire Mahé", proposition_type: "Exposition", discipline: "Peinture" },
          applicationStatus: "retained",
          shouldPromptInstall: false,
          currentTask: {
            id: "t-1",
            code: "prep_j30",
            title: "Préparer votre installation",
            description: "5 points à vérifier pour le 8 quai Turenne",
            dueAt: "2027-09-09T18:00:00Z",
            actionRoute: "/artiste/preparer",
            progressDone: 2,
            progressTotal: 5,
          },
          agreed: {
            venue: "8 quai Turenne · confirmé",
            neighbors: "Tom Rivière, Inès Garnier",
            days: "Samedi et dimanche",
            equipment: "1 table · 2 chaises · 3 grilles",
            referent: "Hélène D.",
          },
          timeline: [
            { code: "application_received", label: "Candidature", state: "done", dateLabel: "4 fév." },
            { code: "prep_j30", label: "Préparer l'installation", state: "current", dateLabel: "avant 9 sept." },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    render(
      <BoArtistHome
        person={person}
        profiles={profiles}
        initialProfileId="ap-1"
        onOpenApplication={vi.fn()}
        onLogout={vi.fn()}
      />
    );

    expect(await screen.findByText("Bonjour Claire")).toBeInTheDocument();
    expect(screen.getByText("Préparer votre installation")).toBeInTheDocument();
    expect(screen.getByText("2 / 5")).toBeInTheDocument();
    expect(screen.getByText("8 quai Turenne · confirmé")).toBeInTheDocument();
    expect(screen.getByText("Tom Rivière, Inès Garnier")).toBeInTheDocument();
    expect(screen.getByText("1 table · 2 chaises · 3 grilles")).toBeInTheDocument();

    // Navigation vers l'onglet Mon lieu (BoArtistVenue)
    fireEvent.click(screen.getByRole("button", { name: "Mon lieu" }));
    expect(await screen.findByText("Hélène D.")).toBeInTheDocument();
  });

  it("propose V4-Installer quand l'artiste est retenu·e sans abonnement push", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      new Response(
        JSON.stringify({
          edition: { id: "ed-2027", year: 2027, label: "Édition 2027", status: "planning" },
          profile: { id: "ap-1", display_name: "Claire Mahé", proposition_type: "Exposition", discipline: "Peinture" },
          applicationStatus: "retained",
          shouldPromptInstall: true,
          currentTask: null,
          agreed: {
            venue: "En cours de placement",
            neighbors: "À confirmer",
            days: "Samedi et dimanche",
            equipment: "À commander",
            referent: "À définir",
          },
          timeline: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(
      <BoArtistHome
        person={person}
        profiles={profiles}
        initialProfileId="ap-1"
        onOpenApplication={vi.fn()}
        onLogout={vi.fn()}
      />
    );

    expect(await screen.findByText("Vous êtes retenu·e !")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Aller à mon espace/i }));
    expect(await screen.findByText("Rien à faire pour le moment")).toBeInTheDocument();
  });
});
