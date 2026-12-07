// @vitest-environment node
//
// Garde-fou lot 3 : les règles Realtime Database du dépôt
// (`firebase-database-rules.json`) doivent refuser les accès non prévus.
//
// Ce test exige l'émulateur Firebase. Il est sauté sans la variable
// FIREBASE_DATABASE_EMULATOR_HOST, donc `npm test` reste vert en local.
// Lancement : `npm run test:rules` (émulateur lancé par firebase emulators:exec).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";

const RULES_PATH = join(process.cwd(), "firebase-database-rules.json");

describe.skipIf(!process.env.FIREBASE_DATABASE_EMULATOR_HOST)(
  "règles Realtime Database (émulateur)",
  () => {
    let env: RulesTestEnvironment;

    beforeAll(async () => {
      env = await initializeTestEnvironment({
        projectId: "demo-feydeau",
        database: { rules: readFileSync(RULES_PATH, "utf8") },
      });
    });

    afterAll(async () => {
      await env?.cleanup();
    });

    beforeEach(async () => {
      await env.clearDatabase();
    });

    // Client non authentifié : c'est le cas d'un visiteur du site.
    const visitor = () => env.unauthenticatedContext().database();

    // Données de départ écrites en contournant les règles (comme le serveur `api/`).
    const seed = (path: string, value: unknown) =>
      env.withSecurityRulesDisabled(async (ctx) => {
        await ctx.database().ref(path).set(value);
      });

    describe("chemins publics", () => {
      it("community-photos : lecture autorisée pour un visiteur", async () => {
        await seed("community-photos/p1", { url: "https://example.test/p1.jpg" });
        await assertSucceeds(visitor().ref("community-photos/p1").once("value"));
      });

      it("community-photos : écriture refusée pour un visiteur", async () => {
        await assertFails(visitor().ref("community-photos/p2").set({ url: "x" }));
      });
    });

    describe("chemins privés (aucun accès direct)", () => {
      it("user-favorites : lecture refusée (contient des e-mails)", async () => {
        await seed("user-favorites/d1", { email: "a@example.test" });
        await assertFails(visitor().ref("user-favorites/d1").once("value"));
      });

      it("user-favorites : écriture refusée", async () => {
        await assertFails(visitor().ref("user-favorites/d2").set({ x: 1 }));
      });

      it("favorites-email-index : lecture refusée (e-mails en clair)", async () => {
        await seed("favorites-email-index/abc", "d1");
        await assertFails(visitor().ref("favorites-email-index/abc").once("value"));
      });

      it("favorites-email-index : écriture refusée", async () => {
        await assertFails(visitor().ref("favorites-email-index/xyz").set("d9"));
      });

      it("artist-overrides : lecture et écriture refusées", async () => {
        await seed("artist-overrides/a1", { name: "x" });
        await assertFails(visitor().ref("artist-overrides/a1").once("value"));
        await assertFails(visitor().ref("artist-overrides/a1").set({ name: "y" }));
      });

      it("test-connection : lecture et écriture refusées", async () => {
        await assertFails(visitor().ref("test-connection").once("value"));
        await assertFails(visitor().ref("test-connection").set({ ok: true }));
      });
    });

    describe("règle par défaut", () => {
      it("racine : lecture refusée (aucun .read global)", async () => {
        await assertFails(visitor().ref("/").once("value"));
      });

      it("chemin inconnu : écriture refusée", async () => {
        await assertFails(visitor().ref("inconnu/x").set({ x: 1 }));
      });
    });
  }
);
