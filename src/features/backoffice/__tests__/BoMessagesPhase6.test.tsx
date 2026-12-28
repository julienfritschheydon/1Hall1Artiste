import { describe, expect, it } from "vitest";
import {
  cleanInboundEmailBody,
  extractEmailAddress,
} from "../../../../api/_bo/messagingHandlers";

describe("Phase 6 — Messagerie unifiée & parsing e-mails Gmail entrants", () => {
  it("extrait proprement l'adresse e-mail normalisée depuis un en-tête Gmail", () => {
    expect(extractEmailAddress("Claire Mahé <Claire.Mahe@Exemple.FR>")).toBe(
      "claire.mahe@exemple.fr"
    );
    expect(extractEmailAddress("  contact@atelier.fr ")).toBe("contact@atelier.fr");
    expect(extractEmailAddress("invalid")).toBe("");
  });

  it("retire les citations de réponse Gmail tout en gardant le message de l'artiste", () => {
    const raw = `Bonjour Julien,
Est-ce que je peux installer mes toiles dès 9h samedi ?

Le lun. 14 sept. 2027 à 10:15, 1 Hall 1 Artiste <collectif@1hall1artiste.fr> a écrit :
> Bonjour Claire,
> Voici votre récapitulatif J-7.`;

    expect(cleanInboundEmailBody(raw)).toBe(
      "Bonjour Julien,\nEst-ce que je peux installer mes toiles dès 9h samedi ?"
    );
  });
});
