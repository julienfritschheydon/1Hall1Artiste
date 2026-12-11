/**
 * Données complètes et constantes du Rallye BD « À l'abordage de l'île Feydeau ».
 * D'après le rallye conçu par la Direction du Patrimoine et de l'Archéologie — Ville de Nantes.
 */
import { getRallyeImagePath } from '@/constants/imagePaths';
import type {
  PierrePosture,
  RallyeCrew,
  RallyeQuestion,
  RallyeStep,
  SpotAnomaly,
} from '@/types/rallye';

export const RALLYE_TOTAL_QUESTIONS = 17;
export const RALLYE_DIPLOMA_THRESHOLD = 9;
export const RALLYE_CAPITAINE_THRESHOLD = 15;
export const RALLYE_MAX_WRONG_BEFORE_REVEAL = 2;

export const SPOT_TARGET_TOLERANCE_PCT = 11.5;
export const SPOT_ANY_TOLERANCE_PCT = 10.0;
export const SPOT_MISSES_BEFORE_SHOW = 3;
export const SPOT_VICTORY_PAUSE_MS = 500;

export const RALLYE_STORAGE_KEY = 'rallye_feydeau_progress_v1';
export const RALLYE_BANNER_DISMISSED_KEY = 'rallye_feydeau_banner_dismissed_v1';

export const RALLYE_CREWS: readonly RallyeCrew[] = [
  { idx: 0, name: 'Les Albatros' },
  { idx: 1, name: 'Les Corsaires' },
  { idx: 2, name: 'Les Capitaines' },
  { idx: 3, name: 'Les Mousses' },
] as const;

export function resolveRallyePierrePath(posture: PierrePosture): string {
  return getRallyeImagePath(`pierre/${posture}.webp`);
}

export function resolveRallyeBdPath(bdKey: string): string {
  return getRallyeImagePath(`bd/${bdKey}.webp`);
}

export function resolveRallyePhotoPath(photoKey: string): string {
  return getRallyeImagePath(`pdf/${photoKey}.webp`);
}

export function resolveRallyeLogoPath(): string {
  return getRallyeImagePath('logo-patrimoine.png');
}

/**
 * Calcule le grade bienveillant affiché sur le diplôme (100 % positif).
 */
export function getRallyeRank(solvedCount: number): string {
  if (solvedCount >= RALLYE_CAPITAINE_THRESHOLD) return 'Capitaine de Feydeau';
  if (solvedCount >= RALLYE_DIPLOMA_THRESHOLD) return 'Matelot Intrépide';
  return 'Mousse Explorateur';
}

/**
 * Met une minuscule en début d'élément de liste orale uniquement pour les articles/déterminants
 * (préserve les noms propres comme Neptune, Cérès, Pierre Rousseau, etc.).
 */
function lowerSpokenListItem(label: string): string {
  if (/^(Un |Une |Des |D'|L'|Il |C'|Les )/.test(label)) {
    return label.charAt(0).toLowerCase() + label.slice(1);
  }
  return label;
}

/**
 * Formate les choix d'une énigme pour une lecture orale naturelle par Pierre.
 * - Si `spokenChoices` est défini (ex. « Choix 1, 2 ou 3. »), l'utilise directement.
 * - Pour les réponses longues (`rows`), numérote sobrement (« 1 : ... 2 : ... »).
 * - Pour les choix courts, énonce une liste naturelle (« A, B, C, ou D ? »).
 */
export function formatRallyeSpokenChoices(question: RallyeQuestion): string {
  if (question.spokenChoices) return question.spokenChoices;
  if (question.opts.length === 0) return '';
  if (question.kind === 'rows') {
    return question.opts.map((o, i) => `${i + 1} : ${o.label}.`).join(' ');
  }
  const labels = question.opts.map((o, i) => (i === 0 ? o.label : lowerSpokenListItem(o.label)));
  if (labels.length === 1) return `${labels[0]}.`;
  return `${labels.slice(0, -1).join(', ')}, ou ${labels[labels.length - 1]} ?`;
}

/**
 * Construit le texte parlé de la partie question + choix (aligné avec les clips `qXX_q.mp3`).
 */
export function buildRallyeSpokenQuestion(question: RallyeQuestion): string {
  const choices = formatRallyeSpokenChoices(question);
  return choices ? `${question.q} ${choices}` : question.q;
}

/**
 * Les 11 étapes réelles sur l'Île Feydeau.
 * Les coordonnées GPS et nearbyLocationIds s'appuient sur src/data/locations.ts.
 */
export const RALLYE_STEPS: readonly RallyeStep[] = [
  {
    index: 0,
    title: 'Place de la Petite Hollande',
    mapPos: { x: 205, y: 576 },
    gps: { latitude: 47.211905, longitude: -1.556958 },
    questionIndices: [0],
    nearbyLocationIds: ['place-petite-hollande-3', 'rue-kervegan-32'],
    gpsFallbackLabel: 'Départ · 0 m',
    stampName: 'Ancre',
    clue: "Départ : la maison de l'armateur se cache au cœur de l'île Feydeau.",
    find: 'la statue de la Vierge sur la place',
    cap: 'Lieu de départ : place de la Petite Hollande.',
    pierre: 'Je pars de la place : avant le grand voyage, les marins confiaient leur route à la Vierge.',
  },
  {
    index: 1,
    title: '19 rue Kervégan',
    mapPos: { x: 240, y: 385 },
    gps: { latitude: 47.212163, longitude: -1.556184 },
    questionIndices: [1],
    nearbyLocationIds: ['quai-turenne-12', 'rue-kervegan-17'],
    gpsFallbackLabel: '85 m · Nord-Est',
    stampName: 'Pirate',
    clue: "Le pirate qui cligne de l'œil nous guide vers le quai Turenne !",
    find: 'la façade ornée de mascarons de pirates',
    cap: 'Rends-toi au 19 rue Kervégan et lève les yeux vers les mascarons.',
    pierre: "Ces mascarons ont des têtes de pirates, et l'un d'eux a l'air d'avoir bataillé !",
  },
  {
    index: 2,
    title: 'Quai Turenne (n°13 & 12)',
    mapPos: { x: 298, y: 455 },
    gps: { latitude: 47.21209, longitude: -1.556349 },
    questionIndices: [2, 3],
    nearbyLocationIds: ['quai-turenne-13', 'quai-turenne-12'],
    gpsFallbackLabel: '70 m · Sud-Est',
    stampName: 'Heurtoir',
    clue: "Les riches maisons d'armateurs ont des cornes d'abondance et des heurtoirs sculptés.",
    find: "des cornes d'abondance et un heurtoir sur une porte",
    cap: 'Tourne à droite rue du Guesclin, puis à droite sur le quai Turenne.',
    pierre: "Cornes d'abondance, heurtoir en forme de main : voilà une vraie maison d'armateur !",
  },
  {
    index: 3,
    title: 'Quai Turenne (n°10 & 9)',
    mapPos: { x: 260, y: 200 },
    gps: { latitude: 47.212736, longitude: -1.555226 },
    questionIndices: [4, 5],
    nearbyLocationIds: ['quai-turenne-10', 'quai-turenne-9', 'quai-turenne-9-concert'],
    gpsFallbackLabel: '95 m · Nord',
    stampName: 'Courage',
    clue: "Pour embarquer, l'armateur cherche un mousse qui n'a peur ni du vent ni des vagues.",
    find: 'Éole (dieu du vent) puis un animal courageux',
    cap: "Reviens sur tes pas le long du quai Turenne jusqu'aux n°10 et n°9.",
    pierre: "Éole pour le vent, le lion pour le courage : tout ce qu'il faut pour prendre la mer !",
  },
  {
    index: 4,
    title: 'Les marches du quai Turenne',
    mapPos: { x: 335, y: 80 },
    gps: { latitude: 47.212747, longitude: -1.554757 },
    questionIndices: [6, 7],
    nearbyLocationIds: ['quai-turenne-8', 'maison-jules-verne'],
    gpsFallbackLabel: '65 m · Nord-Est',
    stampName: 'Loire',
    clue: "L'île reposait sur le sable de la Loire : c'est pour ça que les maisons penchent !",
    find: "l'escalier avec vue sur le quai et les façades penchées",
    cap: 'Remonte les marches sur ta droite pour admirer le quai Turenne.',
    pierre: "D'ici, on devine l'ancienne île entourée par la Loire. Et ces immeubles penchés, tu as vu ?",
  },
  {
    index: 5,
    title: 'Nord cours Olivier de Clisson',
    mapPos: { x: 335, y: 22 },
    gps: { latitude: 47.213307, longitude: -1.554879 },
    questionIndices: [8, 9],
    nearbyLocationIds: ['maison-jules-verne', 'quai-turenne-8'],
    tramwayAlert: true,
    gpsFallbackLabel: '50 m · Nord',
    stampName: 'Neptune',
    clue: "La maison de notre armateur n'est pas de ce côté du cours : on repart vers le sud !",
    find: 'des mascarons mythologiques (n°3) et la rue des Poissonniers',
    cap: 'Traverse le cours Olivier de Clisson et le tramway avec prudence, puis longe le quai Turenne.',
    pierre: "Des dieux de la mer et une rue aux poissons : l'île a bien des secrets !",
    milestone: 'Mi-parcours ! Tu peux déjà voir ton avancement dans le Carnet de bord.',
  },
  {
    index: 6,
    title: 'Rue Kervégan : le mystère du « P »',
    mapPos: { x: 219, y: 120 },
    gps: { latitude: 47.212473, longitude: -1.556215 },
    questionIndices: [10],
    nearbyLocationIds: ['quai-turenne-9', 'allee-duguay-trouin-9-10'],
    tramwayAlert: true,
    gpsFallbackLabel: '90 m · Sud-Ouest',
    stampName: 'Puits',
    clue: "L'équipage repère les puits d'eau douce marqués d'un « P » avant d'embarquer.",
    find: 'une plaque murale avec un petit « P » sous le numéro 11',
    cap: 'Prends à gauche rue Kervégan en retraversant le cours Olivier de Clisson.',
    pierre: 'Regarde ce petit « P » gravé sous le numéro 11, quel mystère !',
  },
  {
    index: 7,
    title: 'Rue Kervégan : visages du monde',
    mapPos: { x: 219, y: 230 },
    gps: { latitude: 47.213066, longitude: -1.555578 },
    questionIndices: [11, 12],
    nearbyLocationIds: ['allee-duguay-trouin-11', 'quai-turenne-10'],
    gpsFallbackLabel: '55 m · Sud',
    stampName: 'Monde',
    clue: "Notre armateur fait voyager ses navires jusqu'en Amérique du Sud (cacao !).",
    find: 'des visages venus des quatre coins du monde',
    cap: "Continue rue Kervégan jusqu'à l'immeuble aux mascarons des continents.",
    pierre: "Des visages venus des quatre coins du monde : c'est là que je veux aller !",
  },
  {
    index: 8,
    title: 'Rue du Guesclin',
    mapPos: { x: 150, y: 312 },
    gps: { latitude: 47.212999, longitude: -1.556253 },
    questionIndices: [13],
    nearbyLocationIds: ['rue-duguesclin', 'allee-duguay-trouin-12'],
    gpsFallbackLabel: '75 m · Sud-Ouest',
    stampName: 'Initiales',
    clue: "Ce n'est pas encore la bonne maison : celle-ci porte les initiales « G et D » !",
    find: 'un grand portail en fer forgé aux initiales',
    cap: 'Prends la prochaine à droite pour arriver rue du Guesclin.',
    pierre: 'Cet armateur de Saint-Malo signait ses balcons de ses initiales. Quel toupet !',
  },
  {
    index: 9,
    title: 'Allée Duguay-Trouin (n°7 & 8)',
    mapPos: { x: 106, y: 105 },
    gps: { latitude: 47.213288, longitude: -1.555537 },
    questionIndices: [14],
    nearbyLocationIds: ['allee-duguay-trouin-9-10', 'allee-duguay-trouin-12'],
    gpsFallbackLabel: '110 m · Nord-Ouest',
    stampName: 'Œil de lynx',
    clue: "On approche ! La maison la plus célèbre de l'île est juste sur cette allée…",
    find: 'deux façades jumelles (jeu des 5 erreurs)',
    cap: "Pars ensuite à droite, le long de l'allée Duguay-Trouin.",
    pierre: "Deux façades jumelles… sauf pour ceux qui ont l'œil. Et toi, tu l'as !",
  },
  {
    index: 10,
    title: 'Le Temple du Goût',
    mapPos: { x: 106, y: 260 },
    gps: { latitude: 47.212323, longitude: -1.55702 },
    questionIndices: [15, 16],
    nearbyLocationIds: ['rue-kervegan-32', 'allee-duguay-trouin-15', 'allee-duguay-trouin-16'],
    gpsFallbackLabel: '80 m · Sud',
    stampName: 'Armateur',
    clue: "Trouvé ! La maison de l'armateur Guillaume Grou est le Temple du Goût !",
    find: 'une façade rocaille avec fronton et la plaque dorée',
    cap: 'Reviens sur tes pas jusqu\'au célèbre « Temple du Goût ».',
    pierre: "Le Temple du Goût ! J'ai retrouvé la maison de mon armateur grâce à toi !",
  },
] as const;

/**
 * Les 5 anomalies vérifiées sur la photo truquée q18_5erreurs (Option B : chasse guidée 1 par 1).
 */
export const SPOT_ANOMALIES: readonly SpotAnomaly[] = [
  {
    id: 'bear',
    x: 90,
    y: 9,
    label: 'Un ours sur le toit !',
    prompt: "Un drôle d'animal s'est glissé tout en haut d'un toit ! Touche-le sur la photo.",
  },
  {
    id: 'pediment',
    x: 70,
    y: 11,
    label: 'Sculpture dans le fronton',
    prompt: "Compare les deux grands triangles (frontons) en haut : l'un a une sculpture en trop ! Touche-la.",
  },
  {
    id: 'dormer',
    x: 56,
    y: 11,
    label: 'Lucarne effacée sur le toit',
    prompt: "Compte les petites fenêtres sur le toit en ardoise : il en manque une à droite ! Touche l'endroit vide.",
  },
  {
    id: 'railing',
    x: 55,
    y: 57,
    label: 'Garde-corps manquant (2e étage)',
    prompt: "Au 2e étage, une fenêtre n'a plus son garde-corps en fer forgé ! Touche-la.",
  },
  {
    id: 'window',
    x: 71,
    y: 41,
    label: "Fenêtre droite au lieu d'arrondie",
    prompt: "Dernier défi œil de lynx : au 2e étage au centre droit, le haut de la fenêtre est droit au lieu d'être arrondi !",
  },
] as const;

/**
 * Les 17 énigmes finales validées (17/17 indices anti-spoiler, 6 drapeaux needsFieldCheck).
 */
export const RALLYE_QUESTIONS: readonly RallyeQuestion[] = [
  {
    id: 1,
    stepIndex: 0,
    kind: 'grid',
    badge: 'Plaques de rue',
    needsFieldCheck: true,
    obsPhoto: 'q01_vierge',
    inlinePhoto: 'q01_vierge',
    look: 'Les marins demandent à la Vierge de protéger leur voyage. Cherche cette statue dans sa niche sur la place.',
    q: 'À quel numéro de la place de la Petite Hollande se trouve-t-elle ?',
    hint: 'Lève les yeux entre le 1er et le 2e étage, puis redescends lire le petit numéro près de la porte !',
    spokenChoices: 'Choix 1, 2, 3 ou 4.',
    opts: [
      { label: 'n° 1', art: { type: 'plaque', txt: 'n° 1' }, tint: 'var(--loire-soft)' },
      { label: 'n° 2', art: { type: 'plaque', txt: 'n° 2' }, tint: 'var(--gold-soft)' },
      { label: 'n° 3', art: { type: 'plaque', txt: 'n° 3' }, tint: 'var(--terra-soft)' },
      { label: 'n° 4', art: { type: 'plaque', txt: 'n° 4' }, tint: '#F1F5F9' },
    ],
    ok: 2,
    explain: 'Bien vu ! Avant de partir en mer, les marins confiaient leur voyage à la Vierge.',
  },
  {
    id: 2,
    stepIndex: 1,
    kind: 'photo',
    badge: 'Photos PDF · 4 Pirates',
    needsFieldCheck: true,
    obsGrid: ['q02_pirate1', 'q02_pirate2', 'q02_pirate3', 'q02_pirate4'],
    look: 'Observe les mascarons de la façade du 19 rue Kervégan : ce sont des visages de pirates sculptés !',
    q: "Un petit détail montre que l'un d'eux s'est beaucoup battu. Lequel ?",
    hint: "Regarde bien les joues : l'un des pirates porte une grande cicatrice (balafre) !",
    spokenChoices: 'Choisis le pirate 1, 2, 3 ou 4.',
    opts: [
      { label: 'Pirate n°1', art: { type: 'photo', src: 'q02_pirate1' }, tint: 'var(--loire-soft)' },
      { label: 'Pirate n°2', art: { type: 'photo', src: 'q02_pirate2' }, tint: 'var(--gold-soft)' },
      { label: 'Pirate n°3', art: { type: 'photo', src: 'q02_pirate3' }, tint: 'var(--terra-soft)' },
      { label: 'Pirate n°4', art: { type: 'photo', src: 'q02_pirate4' }, tint: '#F1F5F9' },
    ],
    ok: 1,
    explain: "Bien vu : le pirate n°2 porte une grande balafre sur la joue — il s'est beaucoup battu ! Et le n°1 te fait un clin d'œil vers la suite.",
  },
  {
    id: 3,
    stepIndex: 2,
    kind: 'grid',
    badge: 'BD Ligne Claire · Cornes',
    needsFieldCheck: true,
    obsPhoto: 'q03_cornes',
    inlinePhoto: 'q03_cornes',
    look: "Au sommet du n°13 quai Turenne, tu aperçois des cornes d'abondance. Elles symbolisent la richesse.",
    q: 'Que trouves-tu dans ces cornes ?',
    hint: 'Ce sont des cadeaux de la nature qui poussent dans les vergers et les jardins !',
    opts: [
      { label: 'Des fruits et des fleurs', art: { type: 'bd', src: 'bd_fruits' }, tint: 'var(--terra-soft)' },
      { label: "Des pièces d'or", art: { type: 'bd', src: 'bd_coins' }, tint: 'var(--gold-soft)' },
      { label: 'Des épis de blé', art: { type: 'bd', src: 'bd_wheat' }, tint: 'var(--loire-soft)' },
      { label: 'Des coquillages', art: { type: 'bd', src: 'bd_shell' }, tint: '#E0F2FE' },
    ],
    ok: 0,
    explain: "Les cornes d'abondance débordent de fruits et de fleurs pour symboliser la richesse !",
  },
  {
    id: 4,
    stepIndex: 2,
    kind: 'grid',
    badge: 'Photo PDF + BD Ligne Claire',
    needsFieldCheck: false,
    obsPhoto: 'q04_main_porte',
    inlinePhoto: 'q04_main_porte',
    look: 'Regarde bien cette main noire en métal sur la grande porte du n°12, quai Turenne.',
    q: "Qu'est-ce que cette main sur la porte ?",
    hint: "On s'en sert pour frapper contre la porte, pas pour appuyer !",
    opts: [
      { label: 'Une sonnette', art: { type: 'bd', src: 'bd_sonnette' }, tint: 'var(--loire-soft)' },
      { label: 'Un gong', art: { type: 'bd', src: 'bd_gong' }, tint: 'var(--gold-soft)' },
      { label: 'Un heurtoir', art: { type: 'bd', src: 'bd_heurtoir' }, tint: 'var(--terra-soft)' },
    ],
    ok: 2,
    explain: "C'est un heurtoir : on soulève la main ou l'anneau et on frappe contre la porte pour prévenir les habitants !",
  },
  {
    id: 5,
    stepIndex: 3,
    kind: 'photo',
    badge: 'Photos PDF · Éole',
    needsFieldCheck: false,
    obsGrid: ['q05_eole1', 'q05_eole2', 'q05_eole3'],
    look: 'Au n°10 quai Turenne, un mascaron représente Éole, le dieu du vent. Le vent se lève quand il souffle !',
    q: 'Lequel de ces trois visages est Éole ?',
    hint: "Cherche celui qui a les deux joues bien gonflées d'air !",
    spokenChoices: 'Choix 1, 2 ou 3.',
    opts: [
      { label: 'Mascaron n°1', art: { type: 'photo', src: 'q05_eole1' }, tint: 'var(--loire-soft)' },
      { label: 'Mascaron n°2', art: { type: 'photo', src: 'q05_eole2' }, tint: 'var(--gold-soft)' },
      { label: 'Mascaron n°3', art: { type: 'photo', src: 'q05_eole3' }, tint: 'var(--terra-soft)' },
    ],
    ok: 0,
    explain: "C'est le n°1 avec ses joues gonflées qui soufflent ! Sans moteur, c'est le vent dans les voiles qui faisait avancer les navires.",
  },
  {
    id: 6,
    stepIndex: 3,
    kind: 'grid',
    badge: 'BD Ligne Claire · Animaux',
    needsFieldCheck: true,
    look: 'En voyageant, on découvre des animaux étonnants. Observe les mascarons du n°9 quai Turenne.',
    q: 'Quel animal symbolise la force et le courage ?',
    hint: "On l'appelle souvent le roi des animaux, avec une grande crinière !",
    opts: [
      { label: 'Un lion', art: { type: 'bd', src: 'bd_lion' }, tint: 'var(--gold-soft)' },
      { label: 'Un ours', art: { type: 'bd', src: 'bd_ours' }, tint: 'var(--terra-soft)' },
      { label: 'Un aigle', art: { type: 'bd', src: 'bd_aigle' }, tint: 'var(--loire-soft)' },
      { label: 'Un taureau', art: { type: 'bd', src: 'bd_taureau' }, tint: '#F1F5F9' },
    ],
    ok: 0,
    explain: 'Le lion ! Il faut beaucoup de courage pour partir au bout du monde.',
  },
  {
    id: 7,
    stepIndex: 4,
    kind: 'grid',
    badge: 'Photos PDF + BD Ligne Claire',
    needsFieldCheck: false,
    obsPair: ['q07_loire_avant', 'q07_loire_apres'],
    obsPairLabels: ["Autrefois : la Loire entourait l'île", "Aujourd'hui : le bras a été comblé"],
    inlinePair: ['q07_loire_avant', 'q07_loire_apres'],
    inlinePairLabels: ['Autrefois', "Aujourd'hui"],
    look: "Monte les marches pour voir le quai Turenne de plus haut, puis compare ces deux photos aériennes d'autrefois et d'aujourd'hui.",
    q: 'Quel élément du paysage a disparu au XXe siècle ?',
    hint: "Regarde ce qui entourait complètement le quartier sur la photo en noir et blanc : de l'eau !",
    opts: [
      { label: 'Un bras de la Loire', art: { type: 'bd', src: 'bd_river' }, tint: 'var(--loire-tint)' },
      { label: 'Une forêt', art: { type: 'bd', src: 'bd_forest' }, tint: '#DCFCE7' },
      { label: 'Une colline', art: { type: 'bd', src: 'bd_hill' }, tint: 'var(--gold-soft)' },
      { label: 'Un pont', art: { type: 'bd', src: 'bd_bridge' }, tint: 'var(--terra-soft)' },
    ],
    ok: 0,
    explain: "Autrefois, ce quartier était une vraie île entourée par la Loire : voilà pourquoi on l'appelle l'île Feydeau !",
  },
  {
    id: 8,
    stepIndex: 4,
    kind: 'rows',
    badge: 'BD Ligne Claire · Pilotis',
    needsFieldCheck: false,
    look: 'Tu remarques que certains immeubles du quai Turenne sont penchés !',
    q: 'Pourquoi penchent-ils autant ?',
    hint: "Regarde le sol de l'île : autrefois, c'était un banc de sable et de vase au milieu de la Loire !",
    opts: [
      { label: 'Les architectes construisaient sans aucun plan', art: { type: 'bd', src: 'bd_noplan' }, tint: 'var(--terra-soft)' },
      { label: 'Les fondations sur pilotis se sont enfoncées dans le sable', art: { type: 'bd', src: 'bd_pilotis' }, tint: 'var(--loire-soft)' },
      { label: 'Les pierres ont été taillées de travers', art: { type: 'bd', src: 'bd_stones' }, tint: 'var(--gold-soft)' },
    ],
    ok: 1,
    explain: 'Les fondations en bois (pilotis), posées sur le sable de la Loire, se sont enfoncées pendant la construction !',
  },
  {
    id: 9,
    stepIndex: 5,
    kind: 'multi',
    badge: 'BD Ligne Claire · Mythologie',
    needsFieldCheck: true,
    look: 'Au n°3 du quai Turenne, plusieurs mascarons représentent des personnages mythologiques.',
    q: 'Lesquels retrouves-tu sur cette façade ?',
    hint: "Il y en a deux à trouver : l'un règne sur l'océan, l'autre sur les moissons !",
    opts: [
      { label: 'Neptune', clue: 'Barbe, couronne & coquillage', art: { type: 'bd', src: 'bd_neptune' }, tint: 'var(--loire-soft)' },
      { label: 'Cérès', clue: "Couronne d'épis de blé", art: { type: 'bd', src: 'bd_ceres' }, tint: 'var(--gold-soft)' },
      { label: 'Bacchus', clue: 'Vigne & grappes de raisin', art: { type: 'bd', src: 'bd_bacchus' }, tint: '#F5F3FF' },
      { label: 'Minerve', clue: 'Casque militaire à panache', art: { type: 'bd', src: 'bd_minerve' }, tint: 'var(--terra-soft)' },
    ],
    ok: [0, 1],
    explain: 'Neptune et Cérès veillent sur la façade : ces mascarons racontent la mythologie, comme les marins racontaient leurs voyages.',
  },
  {
    id: 10,
    stepIndex: 5,
    kind: 'rows',
    badge: 'BD Ligne Claire · Poissonniers',
    needsFieldCheck: false,
    look: 'Emprunte la petite rue des Poissonniers, juste à côté du quai Turenne.',
    q: "Pourquoi cette rue s'appelle-t-elle ainsi ?",
    hint: 'On était tout près des bateaux de pêche de la Loire : on y vendait la pêche du jour !',
    opts: [
      { label: 'Il y avait autrefois un grand marché au poisson ici', art: { type: 'bd', src: 'bd_fishmarket' }, tint: 'var(--loire-soft)' },
      { label: 'Les poissons de la Loire sautaient tout seuls dans la rue', art: { type: 'bd', src: 'bd_fishjump' }, tint: 'var(--gold-soft)' },
      { label: 'Une petite chapelle réservée aux poissonniers se trouvait au bout de la rue', art: { type: 'bd', src: 'bd_chapel' }, tint: 'var(--terra-soft)' },
    ],
    ok: 0,
    explain: "À cet endroit de l'île se trouvait autrefois le marché au poisson tout près des bateaux !",
  },
  {
    id: 11,
    stepIndex: 6,
    kind: 'grid',
    badge: 'Photo PDF + BD Ligne Claire',
    needsFieldCheck: false,
    obsPhoto: 'q13_plaque11p',
    inlinePhoto: 'q13_plaque11p',
    look: 'Retrouve cette plaque murale « 11 P » dans la rue Kervégan, où un petit « P » figure sous le numéro.',
    q: 'Que signifie ce petit « P » ?',
    hint: "Pense à quelque chose de très utile pour puiser de l'eau fraîche dans la cour !",
    opts: [
      { label: 'Un pâtissier habitait ici', art: { type: 'bd', src: 'bd_pastry' }, tint: 'var(--gold-soft)' },
      { label: "Il y a un puits dans l'immeuble", art: { type: 'bd', src: 'bd_well' }, tint: 'var(--loire-soft)' },
      { label: "C'était une prison", art: { type: 'bd', src: 'bd_prison' }, tint: 'var(--terra-soft)' },
    ],
    ok: 1,
    explain: "Le petit « P » indique qu'on peut trouver un puits d'eau douce dans cet immeuble !",
  },
  {
    id: 12,
    stepIndex: 7,
    kind: 'grid',
    badge: 'Photo PDF + BD Ligne Claire',
    needsFieldCheck: false,
    obsPhoto: 'q15_plumes',
    inlinePhoto: 'q15_plumes',
    look: 'Regarde bien ce personnage sculpté sur la façade de la rue Kervégan.',
    q: 'Que porte ce personnage sur la tête ?',
    hint: "Regarde le grand éventail tout en haut de sa tête : on dirait les ailes d'un oiseau !",
    opts: [
      { label: 'Une coiffe de plumes', art: { type: 'bd', src: 'bd_feathers' }, tint: 'var(--terra-soft)' },
      { label: 'Un turban', art: { type: 'bd', src: 'bd_turban' }, tint: 'var(--loire-soft)' },
      { label: 'Un chapeau de paille', art: { type: 'bd', src: 'bd_strawhat' }, tint: 'var(--gold-soft)' },
      { label: 'Une couronne de fleurs', art: { type: 'bd', src: 'bd_flowers' }, tint: '#FCE7F3' },
    ],
    ok: 0,
    explain: 'Bien vu ! Il porte une grande coiffe de plumes.',
  },
  {
    id: 13,
    stepIndex: 7,
    kind: 'grid',
    badge: 'Double Photo PDF · Cartographie',
    needsFieldCheck: false,
    obsPair: ['q15_plumes', 'q16_amsud'],
    obsPairLabels: ["Visage de l'homme", 'Visage de la femme'],
    inlinePair: ['q15_plumes', 'q16_amsud'],
    inlinePairLabels: ['Homme (plumes)', 'Femme (plumes)'],
    look: 'Ces deux visages sculptés rue Kervégan — un homme et une femme portant des coiffes de plumes — symbolisent le même continent.',
    q: 'Quel continent ces deux visages représentent-ils ?',
    hint: "Pense au continent d'où vient le cacao (pour le chocolat !) et les grandes coiffes de plumes.",
    opts: [
      { label: "L'Afrique", art: { type: 'continent', key: 'afrique' }, tint: 'var(--gold-soft)' },
      { label: "L'Asie", art: { type: 'continent', key: 'asie' }, tint: 'var(--terra-soft)' },
      { label: "L'Amérique du Sud", art: { type: 'continent', key: 'amsud' }, tint: 'var(--loire-tint)' },
      { label: "L'Europe", art: { type: 'continent', key: 'europe' }, tint: '#E0F2FE' },
    ],
    ok: 2,
    explain: "L'Amérique du Sud ! Les navires en rapportaient du cacao, transformé à Nantes dans les chocolateries.",
  },
  {
    id: 14,
    stepIndex: 8,
    kind: 'iron_direct',
    badge: 'Photo PDF · Initiales Fer Forgé',
    needsFieldCheck: true,
    obsPhoto: 'q17_ferronnerie',
    inlinePhoto: 'q17_ferronnerie',
    look: 'Rue Du Guesclin, un grand immeuble porte les initiales de son armateur de Saint-Malo dans ces ferronneries.',
    q: 'Quelles sont les deux lettres que tu peux y lire ?',
    hint: "Cherche le rond en fer forgé tout au milieu de la grille : deux grandes lettres s'y croisent !",
    spokenChoices: 'L et B, G et D, P et R, ou M et S ?',
    opts: [
      { label: 'L et B', letters: 'L · B', tint: 'var(--loire-soft)' },
      { label: 'G et D', letters: 'G · D', tint: 'var(--gold-soft)' },
      { label: 'P et R', letters: 'P · R', tint: 'var(--terra-soft)' },
      { label: 'M et S', letters: 'M · S', tint: '#F8FAFC' },
    ],
    ok: 1,
    explain: 'Bien vu : les armateurs signaient leurs balcons en fer forgé de leurs initiales !',
  },
  {
    id: 15,
    stepIndex: 9,
    kind: 'spot',
    badge: 'Chasse Guidée · 5 Erreurs',
    needsFieldCheck: false,
    obsPhoto: 'q18_5erreurs',
    look: "Les façades du n°7 et du n°8 de l'allée Duguay-Trouin sont identiques en vrai. Compare avec la photo truquée du livret !",
    q: 'Chasse aux 5 erreurs : trouve-les une par une !',
    hint: 'Touche « Agrandir » pour voir la façade en plein écran, et compare bien la maison de gauche et celle de droite !',
    opts: [],
    ok: null,
    explain: "5 sur 5, œil de lynx ! L'ours sur le toit, la sculpture du fronton, la lucarne gommée, le garde-corps disparu et la fenêtre droite !",
  },
  {
    id: 16,
    stepIndex: 10,
    kind: 'grid',
    badge: 'Photos PDF · Temple du Goût',
    needsFieldCheck: false,
    obsPhoto: 'q19_temple_facade',
    inlinePhoto: 'q19_temple_facade',
    look: 'Observe la richesse de la façade du Temple du Goût : style rocaille, mascarons, balcons et un grand fronton au sommet.',
    q: 'De quoi les architectes se sont-ils inspirés ?',
    hint: 'Regarde le grand triangle (fronton) tout en haut de la façade !',
    opts: [
      { label: "D'une pyramide égyptienne", art: { type: 'photo', src: 'q19_pyramide' }, tint: 'var(--gold-soft)' },
      { label: "D'un temple grec antique", art: { type: 'photo', src: 'q19_temple_grec' }, tint: 'var(--loire-soft)' },
      { label: "D'un château du Moyen-Âge", art: { type: 'photo', src: 'q19_chateau' }, tint: 'var(--terra-soft)' },
    ],
    ok: 1,
    explain: "Le fronton triangulaire et les colonnes s'inspirent directement des temples de l'Antiquité grecque !",
  },
  {
    id: 17,
    stepIndex: 10,
    kind: 'plaque_rows',
    badge: 'Photo PDF · Plaques Finale',
    needsFieldCheck: false,
    obsPhoto: 'q20_entree',
    inlinePhoto: 'q20_entree',
    look: 'Une plaque dorée est posée à côté de la grande porte bleue du Temple du Goût : elle donne le nom du propriétaire !',
    q: "Quel est le nom de l'armateur du Temple du Goût ?",
    hint: 'Un prénom et un nom de famille qui commencent tous les deux par la lettre G…',
    opts: [
      { label: 'Pierre Rousseau' },
      { label: 'Guillaume Grou' },
      { label: 'Jacques Berouette' },
      { label: 'N. de la Villestreux' },
    ],
    ok: 1,
    explain: "C'est bien Guillaume Grou ! Pierre a retrouvé la maison de son armateur grâce à toi !",
  },
] as const;
