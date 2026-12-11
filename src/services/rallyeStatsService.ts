/**
 * Service client de statistiques anonymes du Rallye BD « À l'abordage de l'île Feydeau ».
 * - Envoi fire-and-forget vers /api/community?scope=rallye-stats (0 donnée personnelle, hors-ligne safe).
 * - Dédoublonnage par partie via localStorage (évite les doubles comptages en cas de replay/rechargement).
 * - Lecture agrégée protégée par token admin pour le tableau de bord /admin + export CSV.
 */
import { getAdminToken } from '@/services/adminAuth';

const RALLYE_STATS_ENDPOINT = '/api/community?scope=rallye-stats';
const SENT_KEYS_STORAGE_KEY = 'rallye_feydeau_stats_sent_v1';

export type RallyeStatEventName =
  | 'started'
  | 'enigma_solved'
  | 'enigma_helped'
  | 'enigma_skipped'
  | 'detour_artist'
  | 'completed'
  | 'diploma_downloaded';

export interface RallyeStatPayload {
  event: RallyeStatEventName;
  questionId?: number;
  duo?: boolean;
  voice?: boolean;
  gps?: boolean;
  rank?: string;
}

export interface RallyeQuestionStatRow {
  id: number;
  solved: number;
  helped: number;
  skipped: number;
}

export interface RallyeDailyStatRow {
  date: string;
  started: number;
  completed: number;
  diplomaDownloaded: number;
  detourArtist: number;
}

export interface RallyeStatsReport {
  range: string;
  totals: {
    started: number;
    completed: number;
    diplomaDownloaded: number;
    detourArtist: number;
    settingsDuo: number;
    settingsVoice: number;
    settingsGps: number;
  };
  ranks: Record<string, number>;
  questions: RallyeQuestionStatRow[];
  daily: RallyeDailyStatRow[];
  generatedAt: string;
}

function readSentKeys(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(SENT_KEYS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeSentKeys(keys: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SENT_KEYS_STORAGE_KEY, JSON.stringify([...keys]));
  } catch {
    // Stockage indisponible (navigation privée stricte) : ignoré silencieusement
  }
}

/**
 * Réinitialise la déduplication lors d'un « Recommencer une nouvelle partie ».
 */
export function resetRallyeStatSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SENT_KEYS_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Envoie un événement anonyme dédoublonné par `dedupKey` (non bloquant, tolérant hors-ligne).
 * Retourne `true` si l'envoi a été déclenché, `false` s'il avait déjà été envoyé dans cette partie.
 */
export function trackRallyeStat(payload: RallyeStatPayload, dedupKey?: string): boolean {
  const key =
    dedupKey ??
    (payload.questionId ? `${payload.event}_q${payload.questionId}` : payload.event);

  const sent = readSentKeys();
  if (sent.has(key)) return false;

  sent.add(key);
  writeSentKeys(sent);

  if (typeof fetch !== 'function') return true;

  try {
    void fetch(RALLYE_STATS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      // Hors-ligne ou dev local sans backend Vercel : ne jamais perturber l'enfant
    });
  } catch {
    // ignore
  }

  return true;
}

/**
 * Récupère les statistiques agrégées du Rallye pour le panneau /admin.
 */
export async function fetchRallyeStats(
  days: '1' | '7' | '30' | 'all' = '30'
): Promise<RallyeStatsReport> {
  const token = getAdminToken();
  const res = await fetch(`${RALLYE_STATS_ENDPOINT}&days=${encodeURIComponent(days)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Endpoint /api/community indisponible en local Vite pur (fonctionne sur Vercel / vercel dev).'
    );
  }

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Erreur HTTP ${res.status}`);
  }
  return data as RallyeStatsReport;
}

/**
 * Génère un fichier CSV (UTF-8 avec BOM pour Excel) récapitulant les statistiques du Rallye.
 */
export function buildRallyeStatsCsv(report: RallyeStatsReport): string {
  const lines: string[] = [];
  lines.push('Section;Indicateur;Valeur');
  lines.push(`Période;Fenêtre;${report.range === 'all' ? 'Tout' : `${report.range} jour(s)`}`);
  lines.push(`Totaux;Parties démarrées;${report.totals.started}`);
  lines.push(`Totaux;Parties terminées;${report.totals.completed}`);
  lines.push(`Totaux;Diplômes téléchargés;${report.totals.diplomaDownloaded}`);
  lines.push(`Totaux;Détours vers artistes/événements;${report.totals.detourArtist}`);
  lines.push(`Options;Mode Duo activé;${report.totals.settingsDuo}`);
  lines.push(`Options;Voix de Pierre activée;${report.totals.settingsVoice}`);
  lines.push(`Options;Guidage GPS activé;${report.totals.settingsGps}`);
  lines.push('');
  lines.push('Énigme;Réussies sans aide;Aidées (Pierre souffle);Passées');
  report.questions.forEach((q) => {
    lines.push(`Énigme ${q.id};${q.solved};${q.helped};${q.skipped}`);
  });
  lines.push('');
  lines.push('Date;Démarrées;Terminées;Diplômes;Détours festival');
  report.daily.forEach((d) => {
    lines.push(`${d.date};${d.started};${d.completed};${d.diplomaDownloaded};${d.detourArtist}`);
  });
  return `\uFEFF${lines.join('\r\n')}`;
}
