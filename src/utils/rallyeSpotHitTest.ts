/**
 * Logique pure du mini-jeu « Chasse aux 5 erreurs » (Énigme 15, Option B).
 * Zéro dépendance DOM pour un test unitaire exhaustif.
 */
import {
  SPOT_ANY_TOLERANCE_PCT,
  SPOT_MISSES_BEFORE_SHOW,
  SPOT_TARGET_TOLERANCE_PCT,
} from '@/data/rallyeData';
import type { SpotAnomaly, SpotTapPoint, SpotTapResult } from '@/types/rallye';

/**
 * Retourne l'index (0..n-1) de la prochaine anomalie non encore trouvée,
 * ou -1 si toutes les anomalies sont déjà trouvées.
 */
export function getCurrentSpotIndex(
  foundIndices: readonly number[],
  totalCount: number
): number {
  for (let i = 0; i < totalCount; i += 1) {
    if (!foundIndices.includes(i)) return i;
  }
  return -1;
}

/**
 * Évalue un appui (en % 0..100 de l'image) :
 * 1. Teste d'abord la cible active avec une tolérance généreuse (11.5 %).
 * 2. Sinon teste toute autre anomalie non encore trouvée (10 %) pour récompenser les trouvailles hors ordre.
 */
export function evaluateSpotTap(
  tap: SpotTapPoint,
  anomalies: readonly SpotAnomaly[],
  foundIndices: readonly number[]
): SpotTapResult {
  const currentIdx = getCurrentSpotIndex(foundIndices, anomalies.length);
  if (currentIdx < 0) {
    return { hit: false, anomalyIndex: -1, outOfOrder: false };
  }

  const target = anomalies[currentIdx];
  if (Math.hypot(tap.x - target.x, tap.y - target.y) <= SPOT_TARGET_TOLERANCE_PCT) {
    return { hit: true, anomalyIndex: currentIdx, outOfOrder: false };
  }

  for (let i = 0; i < anomalies.length; i += 1) {
    if (i === currentIdx || foundIndices.includes(i)) continue;
    const candidate = anomalies[i];
    if (Math.hypot(tap.x - candidate.x, tap.y - candidate.y) <= SPOT_ANY_TOLERANCE_PCT) {
      return { hit: true, anomalyIndex: i, outOfOrder: true };
    }
  }

  return { hit: false, anomalyIndex: -1, outOfOrder: false };
}

/**
 * Indique si le bouton coup de pouce « Montrer » de Pierre doit être affiché.
 */
export function shouldOfferSpotReveal(missesOnCurrent: number): boolean {
  return missesOnCurrent >= SPOT_MISSES_BEFORE_SHOW;
}
