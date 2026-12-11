import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  RALLYE_BANNER_DISMISSED_KEY,
  RALLYE_DIPLOMA_THRESHOLD,
  RALLYE_STORAGE_KEY,
} from '@/data/rallyeData';
import {
  dismissRallyeBanner,
  isRallyeBannerDismissed,
  useRallyeProgress,
} from '@/hooks/useRallyeProgress';

describe('useRallyeProgress — persistance et règles de progression', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('initialise une partie vierge avec réglages actifs par défaut', () => {
    const { result } = renderHook(() => useRallyeProgress());
    expect(result.current.solvedCount).toBe(0);
    expect(result.current.completedStepsCount).toBe(0);
    expect(result.current.isDiplomaUnlocked).toBe(false);
    expect(result.current.hasStarted).toBe(false);
    expect(result.current.progress.settings).toEqual({
      duo: true,
      voice: true,
      gps: true,
    });
  });

  it('persiste les énigmes résolues dans localStorage et calcule les statuts d étape', () => {
    const { result, unmount } = renderHook(() => useRallyeProgress());

    act(() => {
      // Étape 1 (q0) complète, Étape 3 (q2 & q3) partielle (q2 seul)
      result.current.markSolved(0);
      result.current.markSolved(2);
    });

    expect(result.current.solvedCount).toBe(2);
    expect(result.current.completedStepsCount).toBe(1);
    expect(result.current.getStepStatus(0)).toBe('done');
    expect(result.current.getStepStatus(1)).toBe('todo');
    expect(result.current.getStepStatus(2)).toBe('partial');

    unmount();

    // Réhydratation après rechargement
    const { result: rehydrated } = renderHook(() => useRallyeProgress());
    expect(rehydrated.current.solvedCount).toBe(2);
    expect(rehydrated.current.getStepStatus(0)).toBe('done');
    expect(rehydrated.current.getStepStatus(2)).toBe('partial');
  });

  it('débloque le diplôme exactement au seuil de 9 énigmes résolues', () => {
    const { result } = renderHook(() => useRallyeProgress());

    act(() => {
      for (let i = 0; i < RALLYE_DIPLOMA_THRESHOLD - 1; i += 1) {
        result.current.markSolved(i);
      }
    });
    expect(result.current.solvedCount).toBe(8);
    expect(result.current.isDiplomaUnlocked).toBe(false);

    act(() => {
      result.current.markSolved(RALLYE_DIPLOMA_THRESHOLD - 1);
    });
    expect(result.current.solvedCount).toBe(9);
    expect(result.current.isDiplomaUnlocked).toBe(true);
  });

  it('récupère proprement si le JSON stocké dans localStorage est corrompu', () => {
    window.localStorage.setItem(RALLYE_STORAGE_KEY, '{invalid-json!!!');
    const { result } = renderHook(() => useRallyeProgress());
    expect(result.current.solvedCount).toBe(0);
    expect(result.current.progress.crewIdx).toBe(1);
  });

  it('permet de modifier réglages, équipage, nom personnalisé et de réinitialiser', () => {
    const { result } = renderHook(() => useRallyeProgress());

    act(() => {
      result.current.updateSettings({ gps: false });
      result.current.setCrewIdx(2);
      result.current.setCustomCrewName('Équipe Jules');
      result.current.markSolved(0);
    });

    expect(result.current.progress.settings.gps).toBe(false);
    expect(result.current.activeCrewName).toBe('Équipe Jules');

    act(() => {
      result.current.resetProgress();
    });

    expect(result.current.solvedCount).toBe(0);
    expect(result.current.activeCrewName).toBe('Les Corsaires');
  });

  it('persiste la fermeture de la bannière de première visite sur la carte', () => {
    expect(isRallyeBannerDismissed()).toBe(false);
    dismissRallyeBanner();
    expect(isRallyeBannerDismissed()).toBe(true);
    expect(window.localStorage.getItem(RALLYE_BANNER_DISMISSED_KEY)).toBe('1');
  });
});
