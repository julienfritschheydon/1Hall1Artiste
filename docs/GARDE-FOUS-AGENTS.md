# Garde-fous déterministes pour un dépôt piloté par des agents

Analyse de l'application au regard du guide générique « Garde-fous déterministes
pour un dépôt piloté par des agents de code ». Le guide vient d'un projet React +
TypeScript + Supabase ; ici la pile est React + TypeScript + Vite, fonctions
serverless sous `api/` (Vercel), Firebase (analytics et base) et Google Sheets.
La méthode s'applique, pas les exemples d'outils.

Principe retenu : une correction récurrente doit devenir un contrôle exécuté en
CI, pas une ligne de prose dans un fichier d'instructions.

## 1. Verdict

- **La fondation existe déjà en partie** : lint, typage et tests sont des
  portes bloquantes de la CI sur chaque PR non brouillon
  (`.github/workflows/ci-deploy.yml`, job `test`).
- **Ce qui manque est le cliquet** : le lint tolère les `any` et les
  désactivations sans plafond. Les agents peuvent en ajouter sans que la CI
  le voie.
- **Une partie du guide ne s'applique pas** : pas de SQL ni de Supabase, pas de
  fichier d'instructions racine à alléger, pas d'interface multilingue.
- **Le travail le plus utile est petit** : cliquet sur les `any` et les
  minuteries, suppression de directives mortes, règle sur les règles Firebase.

## 2. État mesuré (branche `ccr-682cf2cc-no15h6`, 6 décembre 2026)

Mesures faites en local avec `npm ci`, `npm run lint`, `npm run typecheck`,
`npx vitest run` et des recherches `grep` sur `src/` et `api/`.

| Contrôle | Résultat |
|---|---|
| ESLint | 0 erreur, 55 avertissements |
| ↳ `no-explicit-any` | 51 avertissements, dont 36 hors tests, shims et `debug/` |
| ↳ directives `eslint-disable` inutiles | 4 (`GuidePortal.tsx` ×2, `SavedEvents.tsx`, `VisitConfirm.tsx`) |
| `eslint-disable` au total | 6 (2 sur `any` dans `ui/command.tsx`, 4 sur `exhaustive-deps`) |
| Typecheck (`tsc` ×3 configurations) | OK, 0 erreur |
| Tests (Vitest) | 49 fichiers, 427 tests, tous verts |
| `@ts-ignore` / `@ts-expect-error` | 1 |
| `setTimeout` hors tests | 42 |
| `useEffect` dans `src/` | 171 occurrences, 31 fichiers de composants |
| `TODO` / `FIXME` / `hack` hors tests | 0 |
| `data-testid` | 0 |
| Règles Firebase (`firebase-database-rules.json`) testées en CI | Aucun test trouvé |
| Accès direct à la base depuis le front | Aucun (`firebase/database` non importé) ; 16 fichiers de composants passent par `fetch()` vers `api/` |
| Import de `api/` depuis `src/` hors tests | Aucun |
| Instructions d'agent (`CLAUDE.md`, `AGENTS.md`) | Aucun fichier à la racine |
| Fusion automatique de PR | Aucun workflow trouvé |

Les 4 « avertissements sans règle » ESLint sont les directives inutiles
listées ci-dessus, que ESLint signale comme messages.

## 3. Application brique par brique

Légende : **Présent** (déjà en place), **Partiel**, **À faire** (applicable
et utile), **Non applicable**, **Faible priorité**.

### 3.1 Lint en CI, en cliquet : **Partiel**

- Présent : job de lint, bloquant, sur PR non brouillon et sur `main` et `staging`.
- Manque : pas de cliquet. Les `any` sont en `warn` et ne bloquent rien. Les
  directives `eslint-disable` ne sont pas comptées.
- Piège observé : la règle `react-hooks/exhaustive-deps` est désactivée dans
  `eslint.config.js`, donc les 4 directives qui la visent ne font rien. Ce sont
  des commentaires morts.
- À faire : un cliquet sur `no-explicit-any` (baseline 36 hors tests, puis
  baisse) et sur les `eslint-disable`. Supprimer les 4 directives inutiles.

### 3.2 Convertir les règles écrites en règles de lint

| Règle | Verdict | Raison |
|---|---|---|
| Lecture sans pagination | Non applicable côté front | Aucune requête de base dans `src/`. À évaluer côté `api/` (`_sheets.ts`, `_visit-db.ts`) si un plafond silencieux est constaté. |
| Texte en dur (i18n) | Non applicable | Application en français, sans bibliothèque i18n. À réévaluer seulement si une version multilingue est prévue. |
| Accès aux données dans un effet | À évaluer | 171 `useEffect`, 16 fichiers qui appellent `fetch()`. Règle à activer seulement après un socle d'appels (voir 3.4). |
| Minuteries en composant | **À faire** | 42 `setTimeout` hors tests. Beaucoup sont légitimes (debounce, animation) : avertissement et cliquet, pas interdiction. |
| Typage contourné | **À faire** | 36 `any` hors tests, 1 `@ts-ignore`. Exiger une description (`ban-ts-comment`) et cliquer sur les `any`. |
| Exposition SQL | Non applicable | Pas de SQL. Équivalent utile : vérifier `firebase-database-rules.json` (voir 3.6). |
| Commentaires de contournement | Faible priorité | 0 `TODO` / `hack` hors tests : déjà propre. |

### 3.3 Frontières d'architecture : **Partiel, valeur réelle**

- Présent de fait : le front n'importe jamais `api/` (seuls des tests le
  font, pour tester les helpers serveur), et l'accès aux données passe par
  `fetch()`.
- À faire : une règle `eslint-plugin-boundaries` ou `no-restricted-imports`
  qui interdit `src/**` → `api/**`, avec une exception pour `**/*.test.ts`.
  Protège les secrets et les jetons qui vivent côté `api/`.
- Non pertinent : la frontière « produit → produit » (pas de monorepo ici).

### 3.4 Un socle qui concentre les API délicates : **Faible priorité**

Le serveur a déjà ses helpers (`_rate-limit.ts`, `_token.ts`, `_visit-db.ts`,
`_sheets.ts`). Le front n'accède pas à la base. Un socle client n'apporte pas
grand-chose tant que ce n'est pas le cas. À reconsidérer si les `fetch()` se
multiplient.

### 3.5 Désherbage au cliquet : **À faire**

- Supprimer les 4 directives `exhaustive-deps` inutiles.
- Faire baisser les `any` et les `setTimeout` fichier par fichier, dans les PR
  qui touchent ces fichiers.

### 3.6 Vérifier sur l'application réelle : **Partiel**

- Présent : `TEST_A_FAIRE/` contient les scénarios de test (cycle complet,
  audits), dont un sous-dossier `FAIT/`. Playwright est dans `package.json`.
- Manque : aucun `data-testid` (0 occurrence). Une carte des fonctionnalités
  avec des identifiants vérifiés en CI n'est donc pas possible en l'état.
- À faire, par ordre de valeur :
  1. Un test CI qui vérifie que les règles Firebase (`firebase-database-rules.json`)
     refusent les écritures non autorisées, avec l'émulateur.
  2. Ajouter des `data-testid` sur les parcours critiques (inscription aux
     visites, file d'attente, portail guide).
  3. Un pilote de navigation réutilisable (Playwright, capture à 320 px).
- Plus tard : comptes de test marqués sur les préversions. Ce point dépend du
  déploiement Vercel et n'a pas été vérifié.

### 3.7 Revue sur preuves : **Partiel**

- Présent : PR brouillon pour les changements sensibles, CI bloquante avant
  passage en « prête pour relecture ».
- À faire : captures publiées sur la PR pour les écrans modifiés (visites,
  portail guide). Utile car une partie des écrans est mobile.

### 3.8 Alléger le fichier d'instructions : **Non applicable**

Aucun `CLAUDE.md` ni `AGENTS.md` à la racine. Si un tel fichier est créé, le
garder court et renvoyer vers les contrôles de la CI, comme le recommande le
guide.

## 4. Organisation du travail des agents

Pratiques du guide comparées au dépôt :

- **Une PR par lot, une seule en CI à la fois** : non vérifié, à décider par
  l'équipe.
- **Relecture indépendante par un second agent** : non présente dans les
  workflows.
- **Fusion automatique des PR non sensibles** : non présente. À ne mettre en
  place qu'après le cliquet et les règles de frontière.
- **PR sensibles en brouillon** : déjà la pratique. Sensibles dans ce dépôt :
  authentification admin (`adminAuth.ts`, `_token.ts`), e-mails sortants
  (`_alert-email.ts`, `_visit-email.ts`, EmailJS), limitation de débit
  (`_rate-limit.ts`), quotas de fonctions (`vercelFunctionBudget`), inscriptions
  aux visites et file d'attente, règles de base Firebase.
- **Jamais de test sauté pour passer** : la CI le permet aujourd'hui sur les
  PR brouillon (les tests ne tournent pas), ce qui est cohérent avec le guide.

## 5. Pièges à surveiller

- Une règle désactivée (`exhaustive-deps`, `no-unused-vars`, `react-refresh`)
  masque les problèmes qu'elle vise. Le cliquet doit compter ces désactivations
  elles aussi.
- Les `any` sont tolérés dans `api/**` et `src/debug/**` par la configuration.
  Le cliquet doit suivre la même exception, sinon il bloque des cas légitimes.
- Les tests importent des helpers de `api/`. La règle de frontière doit donc
  exclure les fichiers de test.
- Le job de CI ne tourne pas sur les brouillons. Un garde-fou « rien n'a
  tourné » reste utile si le job est sauté par erreur.

## 6. Ordre proposé pour ce dépôt

1. **Cliquet** sur `no-explicit-any` et `eslint-disable`, baseline actuelle.
   Supprimer les 4 directives mortes dans la même PR.
2. **Frontière** `src/**` → `api/**`, exception pour les tests.
3. **Test des règles Firebase** en CI avec l'émulateur.
4. **Cliquet sur les minuteries** (`setTimeout`), avec une liste d'exceptions
   motivées (debounce, animation) dans un seul fichier de configuration.
5. **`data-testid`** sur les parcours critiques, puis carte des fonctionnalités.
6. **Captures sur PR** pour les écrans modifiés.
7. Le reste (socle client, règle sur les effets, fusion automatique) seulement
   après les étapes 1 à 3.

## 7. Planning d'exécution

Chaque lot est une PR. Une seule PR de ce plan est en CI à la fois. Les tailles
sont relatives (S, M, L) : elles ne sont pas des durées.

| Lot | Contenu | Taille | Dépend de | Qui |
|---|---|---|---|---|
| 1 | Cliquet `no-explicit-any` et `eslint-disable`, suppression des 4 directives mortes | S | — | Agent ; relecture Julien |
| 2 | Règle de frontière `src/**` → `api/**`, exception pour `*.test.ts` | S | — | Agent |
| 3 | Test CI des règles Firebase avec l'émulateur | M | Mise en place de l'émulateur dans la CI | Agent en brouillon ; fusion par Julien (sensible) |
| 4 | Cliquet sur `setTimeout`, liste d'exceptions dans un seul fichier | M | Validation des exceptions par Julien | Agent ; choix réservés proposés un par un |
| 5 | `data-testid` sur les parcours critiques, puis carte des fonctionnalités | L | — | Agent |
| 6 | Captures publiées sur la PR pour les écrans modifiés | M | Lot 5 souhaitable, non bloquant | Agent |
| 7 | Socle client, règle sur les effets, fusion automatique | L | Lots 1 à 3 | Décision de Julien avant tout travail |

État après le lot 4 (cliquet) : `setTimeout` hors tests, de 35 à 18 ; les exceptions
motivées (affichage, debounce, délai d'annulation réseau) sont dans
`scripts/garde-fous-exceptions.json`. Les 18 restants sont des effets différés
(navigation, rechargement, ouverture différée) : ils relèvent de la règle sur les
effets du lot 7. `no-explicit-any` reste à 51 et `eslint-disable` à 2.

État après le lot 7 (règle sur les effets) : un composant, une page, un hook ou un
contexte n'appelle plus `fetch()` directement pour toute nouvelle écriture. Le point
d'entrée est `src/lib/apiClient.ts` (`apiFetch`, chemin limité à `/api/`, délai
d'annulation). Le cliquet `fetch-direct` compte 3 appels restants, tous hors `api/` : l'envoi vers
Cloudinary, l'image externe d'un événement et `version.json`. Ils ne passent pas par
`apiFetch` (qui n'accepte que `/api/`) et restent comptés. Les 31 autres appels
vers `api/` sont migrés, avec le délai de 15 s. La fusion automatique
est retirée du périmètre, sur décision de Julien.

Ordre de passage :

- **Phase A** : lots 1 et 2, en parallèle. Ce sont les plus petits et ils
  fixent la baseline du cliquet.
- **Phase B** : lot 3, puis lot 4. Le lot 3 demande une mise en place de
  l'émulateur ; le lot 4 demande la validation des exceptions.
- **Phase C** : lots 5 et 6.
- **Phase D** : lot 7, seulement si les phases A et B sont stables.

Critère de fin de chaque lot : la CI passe sans test sauté, le cliquet ne
régresse pas, et le compteur concerné figure dans le document.

Points à trancher par Julien avant de démarrer :

1. Faut-il bloquer les `any` dans `api/**` et `src/debug/**` comme aujourd'hui,
   ou les intégrer au cliquet ?
2. La liste des exceptions de minuteries (lot 4) est-elle correcte ?
3. Le lot 7 reste-t-il dans le périmètre, ou est-il reporté ?

## 8. Limites de cette analyse

- Les comptages `grep` sont approximatifs : ils ne distinguent pas les
  `setTimeout` légitimes des autres. Seul le lint est exact.
- Pagination côté serveur, quotas et e-mails n'ont pas été lus en détail.
- Le contenu de `TEST_A_FAIRE/` n'a été qu'effleuré.
- Les mesures portent sur la branche de travail au moment de l'analyse. Les
  chiffres doivent être recomptés sur `main` avant d'être annoncés (le guide
  insiste sur ce point).
