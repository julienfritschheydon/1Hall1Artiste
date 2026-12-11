/**
 * Types TypeScript stricts pour le Rallye BD « À l'abordage de l'île Feydeau ».
 */

export type RallyeScreen =
  | 'welcome'
  | 'settings'
  | 'plan'
  | 'enigma'
  | 'finish'
  | 'diploma';

export type PierrePosture = 'accueil' | 'indice' | 'bravo' | 'diplome' | 'tramway';

export type ContinentKey = 'afrique' | 'asie' | 'amsud' | 'europe';

export type RallyeArt =
  | { type: 'bd'; src: string }
  | { type: 'photo'; src: string }
  | { type: 'plaque'; txt: string }
  | { type: 'continent'; key: ContinentKey };

export interface RallyeOption {
  label: string;
  clue?: string;
  letters?: string;
  art?: RallyeArt;
  tint?: string;
}

export type RallyeQuestionKind =
  | 'grid'
  | 'photo'
  | 'rows'
  | 'multi'
  | 'iron_direct'
  | 'spot'
  | 'plaque_rows';

export interface RallyeQuestion {
  /** Identifiant 1..17 */
  id: number;
  /** Index de l'étape parente (0..10) */
  stepIndex: number;
  kind: RallyeQuestionKind;
  badge: string;
  /** Indique si la réponse doit être confirmée sur le terrain (Île Feydeau) */
  needsFieldCheck: boolean;
  /** Clé de photo unique pour la phase « Lève le nez » */
  obsPhoto?: string;
  /** Grille de photos pour la phase « Lève le nez » (Q2, Q5) */
  obsGrid?: string[];
  /** Paire de photos avant/après ou homme/femme pour la phase « Lève le nez » */
  obsPair?: [string, string];
  obsPairLabels?: [string, string];
  /** Photo affichée dans la carte question (zoomable) */
  inlinePhoto?: string;
  /** Paire de photos affichée dans la carte question (Q7, Q13) */
  inlinePair?: [string, string];
  inlinePairLabels?: [string, string];
  /** Consigne d'observation terrain */
  look: string;
  /** Intitulé de la question */
  q: string;
  /** Indice bienveillant de Pierre (anti-spoiler) */
  hint: string;
  /** Formulation orale concise des choix (ex. « Choix 1, 2 ou 3. » pour éviter les répétitions audio) */
  spokenChoices?: string;
  /** Choix (vide uniquement pour Q15 kind='spot') */
  opts: RallyeOption[];
  /** Index de bonne réponse (number) ou tableau d'index (multi) ; null pour spot */
  ok: number | number[] | null;
  /** Explication culturelle affichée sur la feuille de victoire */
  explain: string;
}

export interface SpotAnomaly {
  id: string;
  /** Coordonnée X en pourcentage (0..100) sur q18_5erreurs */
  x: number;
  /** Coordonnée Y en pourcentage (0..100) sur q18_5erreurs */
  y: number;
  /** Intitulé court affiché au succès */
  label: string;
  /** Défi guidé affiché à l'enfant */
  prompt: string;
}

export interface SpotTapPoint {
  x: number;
  y: number;
}

export interface SpotTapResult {
  hit: boolean;
  anomalyIndex: number;
  outOfOrder: boolean;
}

export interface RallyeStep {
  /** Index 0..10 (étape affichée 1..11) */
  index: number;
  title: string;
  /** Position dans le repère de la carte 400x600 */
  mapPos: { x: number; y: number };
  /** Coordonnées GPS réelles sur l'Île Feydeau */
  gps: { latitude: number; longitude: number };
  /** Index des questions (0..16) rattachées à cette étape */
  questionIndices: number[];
  /** IDs des lieux correspondants dans src/data/locations.ts pour lier les événements du festival */
  nearbyLocationIds: string[];
  /** Active l'alerte BD sécurité Tramway (Étapes 6 et 7) */
  tramwayAlert?: boolean;
  /** Distance indicative affichée quand le GPS n'est pas actif */
  gpsFallbackLabel: string;
  stampName: string;
  clue: string;
  find: string;
  cap: string;
  pierre: string;
  milestone?: string;
}

export interface RallyeSettings {
  duo: boolean;
  voice: boolean;
  gps: boolean;
}

export type RallyeResumableScreen = 'plan' | 'enigma' | 'finish' | 'diploma';

export interface RallyeProgressState {
  /** Map index de question (0..16) -> résolu */
  solvedMap: Record<number, boolean>;
  /** Map index de question (0..16) -> passé */
  skippedMap: Record<number, boolean>;
  settings: RallyeSettings;
  crewIdx: number;
  customCrewName: string;
  lastStepIdx: number;
  lastScreen: RallyeResumableScreen;
  lastQuestionIdx: number;
}

export interface RallyeDetourContext {
  stepIndex: number;
  questionIndex: number;
  solved: boolean;
}

export type RallyeStepStatus = 'todo' | 'partial' | 'done';

export interface RallyeCrew {
  idx: number;
  name: string;
}
