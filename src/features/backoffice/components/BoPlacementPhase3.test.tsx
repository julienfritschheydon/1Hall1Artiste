import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BoArtistVenue } from "./BoArtistVenue";
import { BoOrgaPlacement } from "./BoOrgaPlacement";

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

describe("L3.2–L3.4 — Placement orga & Mon lieu artiste", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("permet à l'orga de proposer un lieu et une zone à un artiste retenu", async () => {
    vi.mocked(apiFetch).mockImplementation(async (path) => {
      if (path.includes("action=orga-placement-list")) {
        return jsonResponse({
          edition: { id: "ed-2027", year: 2027, label: "Édition 2027" },
          artists: [
            {
              id: "app-1",
              artist_profile_id: "ap-1",
              display_name: "Claire Mahé",
              photo_path: null,
              proposition_type: "Exposition",
              discipline: "Peinture",
              artwork_format: "40×50 cm",
              artwork_count: 12,
              dispositions: ["Mural"],
              desired_neighbor: "",
              days_mode: "both",
              placement: null,
            },
          ],
          venues: [
            {
              id: "v-1",
              public_location_id: "quai-turenne-8",
              name: "8 quai Turenne",
              address: "8 allée Turenne",
              capacity: 3,
              is_concert_venue: false,
              notes: "",
              placedCount: 1,
              referent: { full_name: "Hélène D.", email: "helene.d@exemple.fr", phone: "06 11 22 33 44" },
              facts: [{ id: "f-1", venue_id: "v-1", category: "lighting", label: "Lumière sur minuterie", details: "", requires_electricity: false }],
              zones: [{ id: "z-1", venue_id: "v-1", name: "Entrée côté quai", description: "", max_artists: 1 }],
            },
          ],
        });
      }
      if (path.includes("action=orga-placement-propose")) {
        return jsonResponse({ ok: true });
      }
      return jsonResponse({}, 404);
    });

    render(<BoOrgaPlacement mode="placement" />);

    expect(await screen.findByText("8 quai Turenne")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Entrée côté quai" }));
    fireEvent.click(screen.getByRole("button", { name: "Proposer ce lieu à Claire Mahé" }));

    expect(await screen.findByText(/Proposé à Claire Mahé/i)).toBeInTheDocument();
  });

  it("permet à l'artiste de confirmer son lieu dans V4-Placement", async () => {
    vi.mocked(apiFetch).mockImplementation(async (path) => {
      if (path.includes("action=artist-venue-get")) {
        return jsonResponse({
          placement: { id: "pl-1", venue_id: "v-1", venue_zone_id: "z-1", status: "proposed" },
          venue: { id: "v-1", name: "8 quai Turenne", address: "8 allée Turenne", notes: "" },
          zone: { id: "z-1", name: "Entrée côté quai", description: "" },
          facts: [{ id: "f-1", venue_id: "v-1", category: "lighting", label: "Lumière sur minuterie", details: "", requires_electricity: false }],
          referent: { id: "p-ref", full_name: "Hélène D.", email: "helene.d@exemple.fr", phone: "06 11 22 33 44" },
        });
      }
      if (path.includes("action=artist-placement-respond")) {
        return jsonResponse({
          ok: true,
          placement: { id: "pl-1", venue_id: "v-1", venue_zone_id: "z-1", status: "confirmed" },
        });
      }
      return jsonResponse({}, 404);
    });

    render(<BoArtistVenue profileId="ap-1" />);

    expect(await screen.findByText("8 quai Turenne")).toBeInTheDocument();
    expect(screen.getByText("Lumière sur minuterie")).toBeInTheDocument();
    expect(screen.getByText("Hélène D.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Je confirme" }));

    await waitFor(() => {
      expect(screen.getByText(/Confirmé\. Vos colocataires voient que vous venez\./i)).toBeInTheDocument();
    });
  });
});
