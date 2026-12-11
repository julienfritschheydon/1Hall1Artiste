// Statistiques anonymes agrégées du Rallye BD « À l'abordage de l'île Feydeau ».
// Stockées dans Firebase RTDB sous `rallye-stats/daily/YYYY-MM-DD`.
// Zéro donnée personnelle (aucun nom, email, GPS ou IP stocké).
//
// Monté sur /api/community?scope=rallye-stats afin de rester sous le plafond
// de 12 fonctions serverless du plan Vercel Hobby.

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { isAdminRequest } from "./_admin.js";
import { rtdbGet, rtdbGetWithEtag, rtdbPutIfMatch } from "./_firebase.js";
import { clientIp, rateLimited, type RateLimitRule } from "./_rate-limit.js";

const STATS_DAILY_PATH = "rallye-stats/daily";
const STATS_POST_RULE: RateLimitRule = { limit: 60, windowMs: 60_000 };
const MAX_CAS_RETRIES = 4;

export type RallyeStatEventType =
  | "started"
  | "enigma_solved"
  | "enigma_helped"
  | "enigma_skipped"
  | "detour_artist"
  | "completed"
  | "diploma_downloaded";

const VALID_EVENTS = new Set<RallyeStatEventType>([
  "started",
  "enigma_solved",
  "enigma_helped",
  "enigma_skipped",
  "detour_artist",
  "completed",
  "diploma_downloaded",
]);

const VALID_RANKS = new Set<string>([
  "Mousse Explorateur",
  "Matelot Intrépide",
  "Capitaine de Feydeau",
]);

interface QuestionDayCounters {
  solved?: number;
  helped?: number;
  skipped?: number;
}

export interface RallyeDailyBucket {
  started?: number;
  completed?: number;
  diplomaDownloaded?: number;
  detourArtist?: number;
  settingsDuo?: number;
  settingsVoice?: number;
  settingsGps?: number;
  ranks?: Record<string, number>;
  questions?: Record<string, QuestionDayCounters>;
}

interface StatPayload {
  event: RallyeStatEventType;
  questionId?: number;
  duo?: boolean;
  voice?: boolean;
  gps?: boolean;
  rank?: string;
}

function todayKeyUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function parsePayload(raw: unknown): StatPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Record<string, unknown>;
  const ev = typeof b.event === "string" ? (b.event as RallyeStatEventType) : null;
  if (!ev || !VALID_EVENTS.has(ev)) return null;

  const payload: StatPayload = { event: ev };

  if (ev === "enigma_solved" || ev === "enigma_helped" || ev === "enigma_skipped") {
    const qId = Number(b.questionId);
    if (!Number.isInteger(qId) || qId < 1 || qId > 17) return null;
    payload.questionId = qId;
  }

  if (ev === "started") {
    payload.duo = Boolean(b.duo);
    payload.voice = Boolean(b.voice);
    payload.gps = Boolean(b.gps);
  }

  if (ev === "diploma_downloaded" && typeof b.rank === "string" && VALID_RANKS.has(b.rank)) {
    payload.rank = b.rank;
  }

  return payload;
}

function applyEventToBucket(
  current: RallyeDailyBucket | null,
  payload: StatPayload
): RallyeDailyBucket {
  const next: RallyeDailyBucket = {
    started: current?.started ?? 0,
    completed: current?.completed ?? 0,
    diplomaDownloaded: current?.diplomaDownloaded ?? 0,
    detourArtist: current?.detourArtist ?? 0,
    settingsDuo: current?.settingsDuo ?? 0,
    settingsVoice: current?.settingsVoice ?? 0,
    settingsGps: current?.settingsGps ?? 0,
    ranks: { ...(current?.ranks ?? {}) },
    questions: { ...(current?.questions ?? {}) },
  };

  switch (payload.event) {
    case "started":
      next.started = (next.started ?? 0) + 1;
      if (payload.duo) next.settingsDuo = (next.settingsDuo ?? 0) + 1;
      if (payload.voice) next.settingsVoice = (next.settingsVoice ?? 0) + 1;
      if (payload.gps) next.settingsGps = (next.settingsGps ?? 0) + 1;
      break;
    case "completed":
      next.completed = (next.completed ?? 0) + 1;
      break;
    case "diploma_downloaded":
      next.diplomaDownloaded = (next.diplomaDownloaded ?? 0) + 1;
      if (payload.rank && next.ranks) {
        next.ranks[payload.rank] = (next.ranks[payload.rank] ?? 0) + 1;
      }
      break;
    case "detour_artist":
      next.detourArtist = (next.detourArtist ?? 0) + 1;
      break;
    case "enigma_solved":
    case "enigma_helped":
    case "enigma_skipped": {
      const qKey = `q${String(payload.questionId).padStart(2, "0")}`;
      const prevQ = next.questions?.[qKey] ?? {};
      const updatedQ: QuestionDayCounters = {
        solved: prevQ.solved ?? 0,
        helped: prevQ.helped ?? 0,
        skipped: prevQ.skipped ?? 0,
      };
      if (payload.event === "enigma_solved") updatedQ.solved = (updatedQ.solved ?? 0) + 1;
      if (payload.event === "enigma_helped") updatedQ.helped = (updatedQ.helped ?? 0) + 1;
      if (payload.event === "enigma_skipped") updatedQ.skipped = (updatedQ.skipped ?? 0) + 1;
      if (next.questions) next.questions[qKey] = updatedQ;
      break;
    }
  }

  return next;
}

async function incrementDailyStat(payload: StatPayload): Promise<boolean> {
  const path = `${STATS_DAILY_PATH}/${todayKeyUtc()}`;
  for (let attempt = 0; attempt < MAX_CAS_RETRIES; attempt++) {
    const { value, etag } = await rtdbGetWithEtag<RallyeDailyBucket>(path);
    const updated = applyEventToBucket(value, payload);
    const ok = await rtdbPutIfMatch(path, updated, etag);
    if (ok) return true;
  }
  return false;
}

function aggregateDailyBuckets(
  dailyMap: Record<string, RallyeDailyBucket> | null,
  daysParam: string
) {
  const allEntries = Object.entries(dailyMap ?? {})
    .filter(([dateKey]) => /^\d{4}-\d{2}-\d{2}$/.test(dateKey))
    .sort(([a], [b]) => a.localeCompare(b));

  let cutoffDate = "";
  if (daysParam !== "all") {
    const numDays = Math.max(1, Math.min(365, Number(daysParam) || 30));
    const cutoff = new Date();
    cutoff.setUTCDate(cutoff.getUTCDate() - (numDays - 1));
    cutoffDate = cutoff.toISOString().slice(0, 10);
  }

  const filtered = cutoffDate
    ? allEntries.filter(([dateKey]) => dateKey >= cutoffDate)
    : allEntries;

  const totals = {
    started: 0,
    completed: 0,
    diplomaDownloaded: 0,
    detourArtist: 0,
    settingsDuo: 0,
    settingsVoice: 0,
    settingsGps: 0,
  };

  const ranks: Record<string, number> = {
    "Mousse Explorateur": 0,
    "Matelot Intrépide": 0,
    "Capitaine de Feydeau": 0,
  };

  const questions = Array.from({ length: 17 }, (_, idx) => ({
    id: idx + 1,
    solved: 0,
    helped: 0,
    skipped: 0,
  }));

  const daily = filtered.map(([date, bucket]) => {
    const started = bucket?.started ?? 0;
    const completed = bucket?.completed ?? 0;
    const diplomaDownloaded = bucket?.diplomaDownloaded ?? 0;
    const detourArtist = bucket?.detourArtist ?? 0;

    totals.started += started;
    totals.completed += completed;
    totals.diplomaDownloaded += diplomaDownloaded;
    totals.detourArtist += detourArtist;
    totals.settingsDuo += bucket?.settingsDuo ?? 0;
    totals.settingsVoice += bucket?.settingsVoice ?? 0;
    totals.settingsGps += bucket?.settingsGps ?? 0;

    if (bucket?.ranks) {
      for (const [rankName, count] of Object.entries(bucket.ranks)) {
        if (VALID_RANKS.has(rankName)) {
          ranks[rankName] = (ranks[rankName] ?? 0) + (Number(count) || 0);
        }
      }
    }

    if (bucket?.questions) {
      for (let i = 0; i < 17; i++) {
        const qKey = `q${String(i + 1).padStart(2, "0")}`;
        const qData = bucket.questions[qKey];
        if (qData) {
          questions[i].solved += Number(qData.solved) || 0;
          questions[i].helped += Number(qData.helped) || 0;
          questions[i].skipped += Number(qData.skipped) || 0;
        }
      }
    }

    return {
      date,
      started,
      completed,
      diplomaDownloaded,
      detourArtist,
    };
  });

  return {
    range: daysParam,
    totals,
    ranks,
    questions,
    daily: daily.reverse(), // Plus récent en premier
    generatedAt: new Date().toISOString(),
  };
}

export async function handleRallyeStats(
  req: VercelRequest,
  res: VercelResponse
): Promise<VercelResponse> {
  if (req.method === "POST") {
    const ip = clientIp(req);
    if (rateLimited("rallye-stats-post", ip, STATS_POST_RULE)) {
      return res.status(429).json({ error: "Trop de requêtes" });
    }

    const payload = parsePayload(req.body);
    if (!payload) {
      return res.status(400).json({ error: "Événement rallye invalide" });
    }

    await incrementDailyStat(payload);
    return res.status(200).json({ ok: true });
  }

  if (req.method === "GET") {
    if (!isAdminRequest(req)) {
      return res.status(401).json({ error: "Authentification admin requise" });
    }
    const rawDays = Array.isArray(req.query.days) ? req.query.days[0] : req.query.days;
    const daysParam = typeof rawDays === "string" && rawDays ? rawDays : "30";
    const dailyMap = await rtdbGet<Record<string, RallyeDailyBucket>>(STATS_DAILY_PATH);
    return res.status(200).json(aggregateDailyBuckets(dailyMap, daysParam));
  }

  return res.status(405).json({ error: "Méthode non autorisée" });
}
