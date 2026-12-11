import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BoInstallApp } from "./BoInstallApp";

vi.mock("@/lib/apiClient", () => ({
  apiFetch: vi.fn(),
}));

import { apiFetch } from "@/lib/apiClient";

describe("L2.3 & L2.4 — BoInstallApp (V4-Installer)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("permet de choisir « Je préfère recevoir les rappels par e-mail » et d'aller à son espace", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      new Response(JSON.stringify({ ok: true, preferredChannel: "email" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const onContinue = vi.fn();
    render(<BoInstallApp edition={null} onContinueToSpace={onContinue} />);

    expect(screen.getByText("Vous êtes retenu·e !")).toBeInTheDocument();
    expect(screen.getByText(/Sur iPhone : touchez Partager/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Je préfère recevoir les rappels par e-mail" }));

    await waitFor(() => {
      expect(screen.getByText(/uniquement vos rappels par e-mail/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Aller à mon espace/i }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });
});
