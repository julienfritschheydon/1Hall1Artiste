# CLAUDE.md — 1 Hall 1 Artiste (Collectif Île Feydeau)

Guide de référence du dépôt pour le développement de l'application publique et du back-office 2027.
Source de vérité produit 2027 : `docs/2027  Section administration et inscription et planning/PLAN-2027.md` et maquettes `maquettes/V4-*.dc.html` + `.png`.

---

## 1. Stack & Architecture

### Front-end
- **Vite 5 + React 18 + TypeScript 5.5** (`src/`).
- **Routing :** `HashRouter` (`react-router-dom` v6) dans `src/App.tsx`.
- **UI :** Tailwind CSS 3 + Radix UI / shadcn (`src/components/ui/`), TanStack Query v5, `react-hook-form` + `zod`, `lucide-react`.
- **Design System Back-office V4** (isolé dans `src/features/backoffice/`) :
  - Couleurs : marine `#1a2138`, bleu `#4a5d94`, orange `#ff7a45` (texte orange `#b94a17`), crème `#fbf7ec`, violet IA `#5b3b9a`.
  - Polices : titres `Lora`, corps `Source Sans 3`.
  - Mobile-first (`390px`), cibles tactiles ≥ 44 px, phrases courtes en français sans jargon, pas d'emoji dans l'UI.

### Back-end & Infrastructure
- **Hébergement :** Vercel (plan Hobby) — fonctions serverless Node dans `api/`.
- **⚠️ Garde-fou critique — Plafond de 12 fonctions serverless Vercel Hobby :**
  - Chaque fichier `api/*.ts` (hors préfixe `_` et hors `runtime: "edge"`) compte pour 1 fonction.
  - Le test `src/services/vercelFunctionBudget.test.ts` bloque le dépassement de 12 routes.
  - **Règle 2027 :** ne pas multiplier les fichiers à la racine de `api/`. Multiplexer les routes back-office dans `api/bo.ts` (code métier dans `api/_bo/*.ts`) et le cron horaire dans `api/bo-cron.ts`, en remplaçant `api/artist-link.ts` et `api/artist-update.ts` pour rester ≤ 12 fonctions.
- **Crons :**
  - Vercel Cron quotidien (`vercel.json`) : `/api/visit-emails?type=daily`.
  - GitHub Actions horaire (`.github/workflows/visit-reminder-3h.yml`) : modèle réutilisé pour le moteur de déroulé 2027 (`/api/bo-cron`, authentifié par `CRON_SECRET`).

### Persistance & Services
- **Existant (appli publique, visites guidées, galerie, rallye) — NE PAS CASSER :**
  - **Firebase Realtime Database** (REST + `FIREBASE_DB_SECRET`, `api/_firebase.ts`) : visites guidées, favoris, overrides artistes, contributions galerie, stats rallye, réglages publication programme (`app-settings/program`).
  - **Google Sheets CSV** (`api/_sheets.ts` + `api/program.ts`) : source historique du programme public.
  - **Cloudinary** (`src/services/cloudinaryService.ts`) : galerie communautaire publique.
  - **EmailJS** (`api/visit-emails.ts`) : e-mails des visites guidées existantes.
- **Socle Back-office 2027 :**
  - **Supabase (Postgres)** : 18 tables métier (`PLAN-2027.md` §6) + `audit_logs` + `email_recovery_requests` + `venues.public_location_id` (mappé sur `LOCATION_IDS` de `src/data/locations.ts` / `api/_sheets.ts` pour alimenter `/api/program` sans ressaisie).
  - **Supabase Storage** : bucket public `program-media` (photos publiées, lieux) + bucket privé `backoffice-private` (candidatures, photos d'écarts matériel, PDF bons de commande, accès via URL signée serveur).
  - **Resend** (`api/_bo/mailer.ts`) : e-mails transactionnels 2027 (OTP 6 chiffres, accusés/résultats, secours J+3 / sans smartphone, bon de commande PDF à la Ville). La messagerie in-app + Web Push PWA portent l'essentiel des échanges.

---

## 2. Garde-fous & Conventions du dépôt

1. **Frontière front / serveur (ESLint) :** `src/` ne doit **jamais** importer `api/` (règle `no-restricted-imports` dans `eslint.config.js`). Les tests peuvent importer les helpers serveur directement.
2. **Point d'entrée réseau (`apiFetch`) :** tout appel du front vers `/api/*` doit passer par `apiFetch()` (`src/lib/apiClient.ts`), qui impose un chemin relatif `/api/` et un timeout par défaut (15 s).
3. **Droits d'accès côté serveur :**
   - `artist` : uniquement ses propres `artist_profiles`, `applications`, `conversations` et son lieu attribué.
   - `referent` : uniquement son lieu attribué (`venues`, `handovers`).
   - `orga` : accès complet + section « Site public & Outils » (regroupant les outils existants de `Admin.tsx` : publication programme, contributions, codes guides, stats rallye, coordonnées carte).
   - Toute action sensible écrit dans `audit_logs`.
4. **Données réglables :** dates clés de l'édition, horaires, textes de notifications et catalogue mobilier sont en base (`editions`, `workflow_steps`, `equipment_items`), jamais codés en dur.
5. **Appli publique intouchée :** les routes publiques (`/map`, `/program`, `/saved`, `/community`, `/reservations`, `/guide`, `/rallye`, `/about`, `/donate`) doivent continuer à fonctionner sans régression.

---

## 3. Commandes utiles

| Action | Commande |
|---|---|
| Serveur de dev | `npm run dev` |
| Vérification TypeScript (front + node + api) | `npm run typecheck` |
| Lint ESLint | `npm run lint` |
| Tests unitaires (Vitest) | `npm test` |
| Build production | `npm run build` |

> **Note état initial (déc. 2026) :** `src/test/firebase-rules.test.ts` échoue si `@firebase/rules-unit-testing` n'est pas installé (test optionnel lié à l'émulateur Firebase). Les 60 autres suites (499 tests) passent, y compris `vercelFunctionBudget.test.ts`.

---

## 4. Organisation des fichiers Back-office 2027

- `supabase/migrations/` : migrations SQL versionnées + `supabase/seed.sql` (données de démo des maquettes).
- `api/bo.ts` & `api/_bo/` : routeur multiplexé + modules serveur (`db.ts`, `auth.ts`, `audit.ts`, `mailer.ts`, `applications.ts`, etc.).
- `api/bo-cron.ts` : exécution horaire idempotente du moteur de déroulé (`L2.1`).
- `src/features/backoffice/` : composants, pages, hooks, clients API et thème V4 pour `/artiste`, `/orga`, `/referent`.
- `scripts/import-2026.ts` : import idempotent des fiches artistes et lieux 2026 vers Supabase (`L1.5`).
