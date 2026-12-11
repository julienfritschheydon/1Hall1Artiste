import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BoApplicationSent } from "./BoApplicationSent";
import type { BoApplicationDetail, BoEditionPublic } from "../client/boClient";

const baseApp: BoApplicationDetail = {
  id: "app-1",
  edition_id: "ed-2027",
  artist_profile_id: "ap-1",
  contact_name: "Claire Mahé",
  contact_email: "claire.mahe@exemple.fr",
  contact_phone: "06 12 34 56 78",
  proposition_type: "Exposition",
  discipline: "Peinture",
  artwork_format: "40×50 cm",
  artwork_count: 12,
  dispositions: ["Mural"],
  desired_neighbor: "",
  days_mode: "both",
  night_storage_needed: false,
  night_storage_details: "",
  schedule_constraints: "",
  message_to_orga: "",
  status: "submitted",
  submitted_at: "2027-02-04T10:00:00Z",
  updated_at: "2027-02-04T10:00:00Z",
};

const openEdition: BoEditionPublic = {
  id: "ed-2027",
  year: 2027,
  label: "Édition 2027",
  status: "open",
  applications_open_at: null,
  applications_close_at: "2099-02-28T23:59:59+01:00",
  results_announcement_at: null,
  festival_day1_date: "2027-09-19",
  festival_day2_date: "2027-09-20",
};

describe("L1.4 — BoApplicationSent (V4-Envoyee)", () => {
  it("affiche le récapitulatif, Et ensuite ? et le bouton Modifier avant la clôture", () => {
    const onEdit = vi.fn();
    render(
      <BoApplicationSent
        application={baseApp}
        edition={openEdition}
        onEdit={onEdit}
        onBackToProfiles={vi.fn()}
      />
    );

    expect(screen.getByText("Candidature envoyée")).toBeInTheDocument();
    expect(screen.getByText("Exposition · peinture")).toBeInTheDocument();
    expect(screen.getByText("Samedi et dimanche")).toBeInTheDocument();
    expect(screen.getByText("Je démonte et remporte")).toBeInTheDocument();
    expect(screen.getByText("Et ensuite ?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Modifier ma candidature" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it("masque le bouton Modifier après la date de clôture", () => {
    const closedEdition: BoEditionPublic = {
      ...openEdition,
      applications_close_at: "2020-02-28T23:59:59+01:00",
    };
    render(
      <BoApplicationSent
        application={baseApp}
        edition={closedEdition}
        onEdit={vi.fn()}
        onBackToProfiles={vi.fn()}
      />
    );

    expect(screen.getByText(/Les candidatures sont désormais closes/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Modifier ma candidature" })).not.toBeInTheDocument();
  });
});
