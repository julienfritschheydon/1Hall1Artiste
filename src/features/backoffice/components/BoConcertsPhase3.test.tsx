import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BoArtistConcertSlot } from "./BoArtistConcertSlot";
import { BoOrgaConcerts } from "./BoOrgaConcerts";
import { buildPublicProgramFromRows } from "../../../../api/_bo/programBridge";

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

describe("L3.6 — Concerts (V4-Creneau & V4-Orga-Concerts)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("grise les créneaux pris et permet à un ensemble de choisir un créneau libre", async () => {
    let chosen = false;
    vi.mocked(apiFetch).mockImplementation(async (path) => {
      if (path.includes("action=concert-slots-list")) {
        return jsonResponse({
          edition: { id: "ed-2027", year: 2027, label: "Édition 2027" },
          myApplicationId: "app-concert-1",
          slots: [
            {
              id: "s-1",
              day_code: "sat",
              start_time: "14:00",
              end_time: "14:30",
              taken: true,
              isMine: false,
              booking: { id: "b-1", status: "validated", ensembleName: null },
            },
            {
              id: "s-2",
              day_code: "sat",
              start_time: "14:45",
              end_time: "15:15",
              taken: chosen,
              isMine: chosen,
              booking: chosen ? { id: "b-2", status: "chosen", ensembleName: "Chorale Label Diva" } : null,
            },
          ],
          unbookedEnsembles: [],
        });
      }
      if (path.includes("action=concert-slot-book")) {
        chosen = true;
        return jsonResponse({ ok: true });
      }
      return jsonResponse({}, 404);
    });

    render(<BoArtistConcertSlot profileId="ap-diva" />);

    expect(await screen.findByText("Déjà pris")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Choisir" }));

    await waitFor(() => {
      expect(screen.getByText(/Votre choix · en attente de validation/i)).toBeInTheDocument();
    });
  });

  it("permet à l'orga de valider un créneau choisi", async () => {
    let status: "chosen" | "validated" = "chosen";
    vi.mocked(apiFetch).mockImplementation(async (path) => {
      if (path.includes("action=concert-slots-list")) {
        return jsonResponse({
          edition: { id: "ed-2027", year: 2027, label: "Édition 2027" },
          myApplicationId: null,
          slots: [
            {
              id: "s-1",
              day_code: "sat",
              start_time: "16:15",
              end_time: "16:45",
              taken: true,
              isMine: false,
              booking: { id: "b-1", status, ensembleName: "Duo Saltimbanques" },
            },
          ],
          unbookedEnsembles: [{ applicationId: "app-2", displayName: "Trio Ondes" }],
        });
      }
      if (path.includes("action=orga-concert-decide")) {
        status = "validated";
        return jsonResponse({ ok: true });
      }
      return jsonResponse({}, 404);
    });

    render(<BoOrgaConcerts />);

    expect(await screen.findByText("Duo Saltimbanques")).toBeInTheDocument();
    expect(screen.getByText("Trio Ondes")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Valider" }));
    await waitFor(() => {
      expect(screen.getByText("Validé")).toBeInTheDocument();
    });
  });
});

describe("Pont /api/program (Supabase -> site public sans ressaisie)", () => {
  it("génère les artistes et événements publics depuis les placements et concerts validés", () => {
    const result = buildPublicProgramFromRows({
      applications: [
        {
          id: "app-expo",
          artist_profile_id: "p-claire",
          proposition_type: "Exposition",
          discipline: "Peinture",
          expo_title: "",
          days_mode: "both",
        },
        {
          id: "app-concert",
          artist_profile_id: "p-diva",
          proposition_type: "Concert / musique",
          discipline: "Chorale",
          expo_title: "",
          days_mode: "sat",
        },
      ],
      profilesById: new Map([
        [
          "p-claire",
          {
            id: "p-claire",
            slug: "claire-mahe",
            display_name: "Claire Mahé",
            presentation: "Peintre nantaise.",
            photo_path: "https://cdn/claire.jpg",
            website: "https://clairemahe-peinture.fr",
            instagram: "@claire.mahe",
            facebook: "",
          },
        ],
        [
          "p-diva",
          {
            id: "p-diva",
            slug: "chorale-label-diva",
            display_name: "Chorale Label Diva",
            presentation: "Ensemble vocal.",
            photo_path: null,
            website: "",
            instagram: "",
            facebook: "",
          },
        ],
      ]),
      placementsByAppId: new Map([
        ["app-expo", { application_id: "app-expo", venue_id: "v-8", status: "confirmed" }],
      ]),
      venuesById: new Map([
        ["v-8", { id: "v-8", name: "8 quai Turenne", public_location_id: "quai-turenne-8" }],
        ["v-cour", { id: "v-cour", name: "Cour ovale", public_location_id: "quai-turenne-9-concert" }],
      ]),
      validatedBookings: [
        {
          application_id: "app-concert",
          day_code: "sat",
          start_time: "14:00:00",
          end_time: "14:30:00",
          venue_id: "v-cour",
        },
      ],
    });

    expect(result.artists).toHaveLength(2);
    expect(result.events).toHaveLength(2);
    expect(result.events[0]).toMatchObject({
      artistId: "claire-mahe",
      locationId: "quai-turenne-8",
      type: "exposition",
      days: ["samedi", "dimanche"],
    });
    expect(result.events[1]).toMatchObject({
      artistId: "chorale-label-diva",
      locationId: "quai-turenne-9-concert",
      type: "concert",
      time: "14h00 - 14h30",
      days: ["samedi"],
    });
  });
});
