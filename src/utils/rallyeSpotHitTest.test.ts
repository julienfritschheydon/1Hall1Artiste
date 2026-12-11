import { describe, expect, it } from 'vitest';
import { SPOT_ANOMALIES } from '@/data/rallyeData';
import {
  evaluateSpotTap,
  getCurrentSpotIndex,
  shouldOfferSpotReveal,
} from '@/utils/rallyeSpotHitTest';

describe('rallyeSpotHitTest — Chasse aux 5 erreurs (Option B)', () => {
  it('retourne la première anomalie non trouvée dans l ordre guidé', () => {
    expect(getCurrentSpotIndex([], 5)).toBe(0);
    expect(getCurrentSpotIndex([0], 5)).toBe(1);
    expect(getCurrentSpotIndex([1], 5)).toBe(0);
    expect(getCurrentSpotIndex([0, 1, 2, 3, 4], 5)).toBe(-1);
  });

  it('valide un appui exact sur la cible courante', () => {
    const first = SPOT_ANOMALIES[0];
    const res = evaluateSpotTap({ x: first.x, y: first.y }, SPOT_ANOMALIES, []);
    expect(res).toEqual({ hit: true, anomalyIndex: 0, outOfOrder: false });
  });

  it('accorde la tolérance doigts (<= 11.5 %) sur la cible active', () => {
    const first = SPOT_ANOMALIES[0]; // (90, 9)
    const res = evaluateSpotTap({ x: first.x - 8, y: first.y + 8 }, SPOT_ANOMALIES, []);
    // hypot(8, 8) = 11.31 <= 11.5
    expect(res).toEqual({ hit: true, anomalyIndex: 0, outOfOrder: false });
  });

  it('récompense aussi une trouvaille hors ordre dans le rayon 10 %', () => {
    const fourth = SPOT_ANOMALIES[3]; // garde-corps (55, 57)
    const res = evaluateSpotTap({ x: fourth.x + 3, y: fourth.y - 3 }, SPOT_ANOMALIES, []);
    expect(res).toEqual({ hit: true, anomalyIndex: 3, outOfOrder: true });
  });

  it('refuse un appui trop loin de toutes les anomalies non trouvées', () => {
    const res = evaluateSpotTap({ x: 10, y: 90 }, SPOT_ANOMALIES, []);
    expect(res).toEqual({ hit: false, anomalyIndex: -1, outOfOrder: false });
  });

  it('ignore une anomalie déjà trouvée', () => {
    const first = SPOT_ANOMALIES[0];
    const res = evaluateSpotTap({ x: first.x, y: first.y }, SPOT_ANOMALIES, [0]);
    expect(res).toEqual({ hit: false, anomalyIndex: -1, outOfOrder: false });
  });

  it('retourne hit=false lorsque toutes les 5 erreurs sont déjà trouvées', () => {
    const res = evaluateSpotTap({ x: 90, y: 9 }, SPOT_ANOMALIES, [0, 1, 2, 3, 4]);
    expect(res).toEqual({ hit: false, anomalyIndex: -1, outOfOrder: false });
  });

  it('propose le bouton Montrer à partir de 3 essais ratés sur la cible courante', () => {
    expect(shouldOfferSpotReveal(0)).toBe(false);
    expect(shouldOfferSpotReveal(1)).toBe(false);
    expect(shouldOfferSpotReveal(2)).toBe(false);
    expect(shouldOfferSpotReveal(3)).toBe(true);
    expect(shouldOfferSpotReveal(5)).toBe(true);
  });
});
