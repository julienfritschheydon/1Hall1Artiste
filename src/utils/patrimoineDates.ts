/**
 * Calcul automatique du 3e week-end de septembre (Journées européennes du Patrimoine).
 * - Règle calendaire : le 3e samedi de septembre tombe toujours entre le 15 et le 21 inclus,
 *   suivi du dimanche (entre le 16 et le 22).
 * - Permet au Rallye BD de n'afficher les cartes « Au programme, tout près » (artistes/concerts)
 *   que lorsque les expositions sont réellement ouvertes.
 */

export interface PatrimoineWeekend {
  year: number;
  saturdayDay: number;
  sundayDay: number;
}

/**
 * Retourne les numéros de jour (en septembre) du samedi et du dimanche
 * du 3e week-end de septembre pour une année donnée.
 */
export function getPatrimoineWeekend(year: number): PatrimoineWeekend {
  // 1er septembre (mois index 8 en JS)
  const firstOfSeptDay = new Date(year, 8, 1).getDay(); // 0=dim .. 6=sam
  const firstSaturday = 1 + ((6 - firstOfSeptDay + 7) % 7);
  const thirdSaturday = firstSaturday + 14;
  return {
    year,
    saturdayDay: thirdSaturday,
    sundayDay: thirdSaturday + 1,
  };
}

/**
 * Indique si la date fournie (par défaut : aujourd'hui) tombe pendant le
 * 3e week-end de septembre (Journées du Patrimoine).
 * Accepte `?forcePatrimoine=1` dans l'URL (query ou hash) pour faciliter les tests avant le jour J.
 */
export function isPatrimoineWeekend(date: Date = new Date(), searchOrHash?: string): boolean {
  const urlFragment =
    searchOrHash ??
    (typeof window !== 'undefined' ? `${window.location.search}${window.location.hash}` : '');
  if (urlFragment.includes('forcePatrimoine=1')) {
    return true;
  }

  // Mois 8 = septembre (0-indexed)
  if (date.getMonth() !== 8) return false;
  const { saturdayDay, sundayDay } = getPatrimoineWeekend(date.getFullYear());
  const day = date.getDate();
  return day === saturdayDay || day === sundayDay;
}
