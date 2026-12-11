/**
 * Hook de persistance locale de la progression du Rallye BD.
 * Gère la sauvegarde défensive dans localStorage (validation du schéma + tolérance navigation privée).
 */
import { useCallback, useMemo, useState } from 'react';
import {
  RALLYE_BANNER_DISMISSED_KEY,
  RALLYE_CREWS,
  RALLYE_DIPLOMA_THRESHOLD,
  RALLYE_STEPS,
  RALLYE_STORAGE_KEY,
  RALLYE_TOTAL_QUESTIONS,
} from '@/data/rallyeData';
import type {
  RallyeDetourContext,
  RallyeProgressState,
  RallyeResumableScreen,
  RallyeSettings,
  RallyeStepStatus,
} from '@/types/rallye';
import { logError } from '@/utils/errorHandling';

const RALLYE_DETOUR_SESSION_KEY = 'rallye_feydeau_detour_v1';
const VALID_RESUMABLE_SCREENS: readonly RallyeResumableScreen[] = [
  'plan',
  'enigma',
  'finish',
  'diploma',
];

export function createDefaultRallyeProgress(): RallyeProgressState {
  return {
    solvedMap: {},
    skippedMap: {},
    settings: {
      duo: true,
      voice: true,
      gps: true,
    },
    crewIdx: 1,
    customCrewName: '',
    lastStepIdx: 0,
    lastScreen: 'plan',
    lastQuestionIdx: 0,
  };
}

function sanitizeBooleanMap(raw: unknown): Record<number, boolean> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<number, boolean> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const idx = Number(k);
    if (Number.isInteger(idx) && idx >= 0 && idx < RALLYE_TOTAL_QUESTIONS && v === true) {
      result[idx] = true;
    }
  }
  return result;
}

export function loadRallyeProgress(): RallyeProgressState {
  const defaults = createDefaultRallyeProgress();
  try {
    if (typeof window === 'undefined' || !window.localStorage) return defaults;
    const raw = window.localStorage.getItem(RALLYE_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<RallyeProgressState> | null;
    if (!parsed || typeof parsed !== 'object') return defaults;

    const crewIdx =
      typeof parsed.crewIdx === 'number' &&
      Number.isInteger(parsed.crewIdx) &&
      parsed.crewIdx >= 0 &&
      parsed.crewIdx < RALLYE_CREWS.length
        ? parsed.crewIdx
        : defaults.crewIdx;

    const lastStepIdx =
      typeof parsed.lastStepIdx === 'number' &&
      Number.isInteger(parsed.lastStepIdx) &&
      parsed.lastStepIdx >= 0 &&
      parsed.lastStepIdx < RALLYE_STEPS.length
        ? parsed.lastStepIdx
        : defaults.lastStepIdx;

    const lastQuestionIdx =
      typeof parsed.lastQuestionIdx === 'number' &&
      Number.isInteger(parsed.lastQuestionIdx) &&
      parsed.lastQuestionIdx >= 0 &&
      parsed.lastQuestionIdx < RALLYE_TOTAL_QUESTIONS
        ? parsed.lastQuestionIdx
        : defaults.lastQuestionIdx;

    const lastScreen: RallyeResumableScreen =
      typeof parsed.lastScreen === 'string' &&
      VALID_RESUMABLE_SCREENS.includes(parsed.lastScreen as RallyeResumableScreen)
        ? (parsed.lastScreen as RallyeResumableScreen)
        : defaults.lastScreen;

    return {
      solvedMap: sanitizeBooleanMap(parsed.solvedMap),
      skippedMap: sanitizeBooleanMap(parsed.skippedMap),
      settings: {
        duo: typeof parsed.settings?.duo === 'boolean' ? parsed.settings.duo : defaults.settings.duo,
        voice: typeof parsed.settings?.voice === 'boolean' ? parsed.settings.voice : defaults.settings.voice,
        gps: typeof parsed.settings?.gps === 'boolean' ? parsed.settings.gps : defaults.settings.gps,
      },
      crewIdx,
      customCrewName:
        typeof parsed.customCrewName === 'string' ? parsed.customCrewName.slice(0, 24) : '',
      lastStepIdx,
      lastScreen,
      lastQuestionIdx,
    };
  } catch (err) {
    logError(err instanceof Error ? err : new Error(String(err)), {
      module: 'useRallyeProgress',
      action: 'loadRallyeProgress',
    });
    return defaults;
  }
}

function saveRallyeProgress(state: RallyeProgressState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(RALLYE_STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    logError(err instanceof Error ? err : new Error(String(err)), {
      module: 'useRallyeProgress',
      action: 'saveRallyeProgress',
    });
  }
}

export function isRallyeBannerDismissed(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(RALLYE_BANNER_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissRallyeBanner(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(RALLYE_BANNER_DISMISSED_KEY, '1');
  } catch (err) {
    logError(err instanceof Error ? err : new Error(String(err)), {
      module: 'useRallyeProgress',
      action: 'dismissRallyeBanner',
    });
  }
}

export function setRallyeDetourReturn(ctx: RallyeDetourContext): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.setItem(RALLYE_DETOUR_SESSION_KEY, JSON.stringify(ctx));
  } catch {
    // ignore storage restrictions
  }
}

export function getRallyeDetourReturn(): RallyeDetourContext | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(RALLYE_DETOUR_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RallyeDetourContext> | null;
    if (
      !parsed ||
      typeof parsed.stepIndex !== 'number' ||
      typeof parsed.questionIndex !== 'number'
    ) {
      return null;
    }
    return {
      stepIndex: Math.max(0, Math.min(RALLYE_STEPS.length - 1, parsed.stepIndex)),
      questionIndex: Math.max(0, Math.min(RALLYE_TOTAL_QUESTIONS - 1, parsed.questionIndex)),
      solved: Boolean(parsed.solved),
    };
  } catch {
    return null;
  }
}

export function clearRallyeDetourReturn(): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.removeItem(RALLYE_DETOUR_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function useRallyeProgress() {
  const [progress, setProgress] = useState<RallyeProgressState>(() => loadRallyeProgress());

  const update = useCallback((updater: (prev: RallyeProgressState) => RallyeProgressState) => {
    setProgress((prev) => {
      const next = updater(prev);
      saveRallyeProgress(next);
      return next;
    });
  }, []);

  const markSolved = useCallback(
    (questionIndex: number) => {
      if (questionIndex < 0 || questionIndex >= RALLYE_TOTAL_QUESTIONS) return;
      update((prev) => {
        const nextSkipped = { ...prev.skippedMap };
        delete nextSkipped[questionIndex];
        return {
          ...prev,
          solvedMap: { ...prev.solvedMap, [questionIndex]: true },
          skippedMap: nextSkipped,
        };
      });
    },
    [update]
  );

  const markSkipped = useCallback(
    (questionIndex: number) => {
      if (questionIndex < 0 || questionIndex >= RALLYE_TOTAL_QUESTIONS) return;
      update((prev) => {
        if (prev.solvedMap[questionIndex]) return prev;
        return {
          ...prev,
          skippedMap: { ...prev.skippedMap, [questionIndex]: true },
        };
      });
    },
    [update]
  );

  const updateSettings = useCallback(
    (patch: Partial<RallyeSettings>) => {
      update((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    [update]
  );

  const setCrewIdx = useCallback(
    (crewIdx: number) => {
      if (crewIdx < 0 || crewIdx >= RALLYE_CREWS.length) return;
      update((prev) => ({ ...prev, crewIdx }));
    },
    [update]
  );

  const setCustomCrewName = useCallback(
    (name: string) => {
      update((prev) => ({ ...prev, customCrewName: name.slice(0, 24) }));
    },
    [update]
  );

  const setLastStepIdx = useCallback(
    (stepIdx: number) => {
      const clamped = Math.max(0, Math.min(RALLYE_STEPS.length - 1, stepIdx));
      update((prev) => (prev.lastStepIdx === clamped ? prev : { ...prev, lastStepIdx: clamped }));
    },
    [update]
  );

  const setResumeLocation = useCallback(
    (screen: RallyeResumableScreen, questionIdx?: number) => {
      update((prev) => {
        const nextQ =
          typeof questionIdx === 'number'
            ? Math.max(0, Math.min(RALLYE_TOTAL_QUESTIONS - 1, questionIdx))
            : prev.lastQuestionIdx;
        if (prev.lastScreen === screen && prev.lastQuestionIdx === nextQ) return prev;
        return { ...prev, lastScreen: screen, lastQuestionIdx: nextQ };
      });
    },
    [update]
  );

  const resetProgress = useCallback(() => {
    const fresh = createDefaultRallyeProgress();
    setProgress(fresh);
    saveRallyeProgress(fresh);
  }, []);

  const solvedCount = useMemo(
    () => Object.keys(progress.solvedMap).length,
    [progress.solvedMap]
  );

  const completedStepsCount = useMemo(
    () =>
      RALLYE_STEPS.filter((step) =>
        step.questionIndices.every((qi) => Boolean(progress.solvedMap[qi]))
      ).length,
    [progress.solvedMap]
  );

  const getStepStatus = useCallback(
    (stepIndex: number): RallyeStepStatus => {
      const step = RALLYE_STEPS[stepIndex];
      if (!step) return 'todo';
      const solvedInStep = step.questionIndices.filter((qi) => Boolean(progress.solvedMap[qi])).length;
      if (solvedInStep === step.questionIndices.length) return 'done';
      if (solvedInStep > 0) return 'partial';
      return 'todo';
    },
    [progress.solvedMap]
  );

  const isDiplomaUnlocked = solvedCount >= RALLYE_DIPLOMA_THRESHOLD;
  const hasStarted =
    solvedCount > 0 || Object.keys(progress.skippedMap).length > 0;
  const activeCrewName =
    progress.customCrewName.trim() || RALLYE_CREWS[progress.crewIdx]?.name || RALLYE_CREWS[0].name;

  return {
    progress,
    solvedCount,
    completedStepsCount,
    isDiplomaUnlocked,
    hasStarted,
    activeCrewName,
    getStepStatus,
    markSolved,
    markSkipped,
    updateSettings,
    setCrewIdx,
    setCustomCrewName,
    setLastStepIdx,
    setResumeLocation,
    resetProgress,
  };
}
