import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BoProfileFound } from "./BoProfileFound";
import type { BoArtistProfileSummary, BoEditionPublic, BoPerson } from "../client/boClient";

const person: BoPerson = {
  id: "p-1",
  email: "claire.mahe@exemple.fr",
  full_name: "Claire Mahé",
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

const profiles: BoArtistProfileSummary[] = [
  {
    id: "ap-1",
    slug: "claire-mahe",
    display_name: "Claire Mahé",
    proposition_type: "Exposition",
    discipline: "Peinture",
    presentation: "Peintre nantaise autour des façades.",
    photo_path: null,
    photo_credit: "",
    website: "https://clairemahe-peinture.fr",
    instagram: "@claire.mahe.peinture",
    facebook: "",
    past_editions: [2025, 2026],
  },
  {
    id: "ap-2",
    slug: "atelier-lune-rousse",
    display_name: "Atelier Lune Rousse",
    proposition_type: "Atelier",
    discipline: "Gravure",
    presentation: "Ateliers de gravure sur tétrapak.",
    photo_path: null,
    photo_credit: "",
    website: "",
    instagram: "@atelier.lunerousse",
    facebook: "",
    past_editions: [2026],
  },
];

describe("L1.2 — BoProfileFound (V4-Retrouve)", () => {
  it("permet de basculer entre plusieurs fiches et transmet la fiche sélectionnée", () => {
    const onContinue = vi.fn();
    render(
      <BoProfileFound
        person={person}
        profiles={profiles}
        applications={[]}
        edition={edition}
        onContinue={onContinue}
        onLogout={vi.fn()}
      />
    );

    expect(screen.getByText("Bon retour, Claire")).toBeInTheDocument();
    expect(screen.getByText("Dernière participation : 2026.")).toBeInTheDocument();
    expect(screen.getByText("Site, Instagram")).toBeInTheDocument();

    // Bascule sur la 2e fiche
    fireEvent.click(screen.getByRole("radio", { name: "Atelier Lune Rousse" }));
    expect(screen.getAllByText("Ateliers de gravure sur tétrapak.").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Continuer ma candidature" }));
    expect(onContinue).toHaveBeenCalledWith({ profileId: "ap-2", initialStep: 2 });
  });

  it("affiche l'accueil nouveau participant si aucune fiche n'existe", () => {
    const onContinue = vi.fn();
    render(
      <BoProfileFound
        person={person}
        profiles={[]}
        applications={[]}
        edition={edition}
        onContinue={onContinue}
        onLogout={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Commencer ma candidature" }));
    expect(onContinue).toHaveBeenCalledWith({ profileId: null, initialStep: 1 });
  });

  it("adapte le CTA lorsqu'un brouillon 2027 existe déjà pour la fiche", () => {
    render(
      <BoProfileFound
        person={person}
        profiles={[profiles[0]]}
        applications={[
          {
            id: "app-1",
            artist_profile_id: "ap-1",
            status: "draft",
            submitted_at: null,
            updated_at: "2027-02-02T10:00:00Z",
          },
        ]}
        edition={edition}
        onContinue={vi.fn()}
        onLogout={vi.fn()}
      />
    );

    expect(screen.getByText("Brouillon 2027 enregistré.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reprendre mon brouillon" })).toBeInTheDocument();
  });
});
