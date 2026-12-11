import { describe, expect, it } from 'vitest';
import { getPatrimoineWeekend, isPatrimoineWeekend } from '@/utils/patrimoineDates';

describe('patrimoineDates — 3e week-end de septembre', () => {
  it('calcule exactement le 3e week-end de septembre pour 2026, 2027 et 2028', () => {
    expect(getPatrimoineWeekend(2026)).toEqual({ year: 2026, saturdayDay: 19, sundayDay: 20 });
    expect(getPatrimoineWeekend(2027)).toEqual({ year: 2027, saturdayDay: 18, sundayDay: 19 });
    expect(getPatrimoineWeekend(2028)).toEqual({ year: 2028, saturdayDay: 16, sundayDay: 17 });
  });

  it('retourne true uniquement le samedi et le dimanche du 3e week-end de septembre', () => {
    // Vendredi 18 sept 2026 -> false
    expect(isPatrimoineWeekend(new Date(2026, 8, 18, 18, 0), '')).toBe(false);
    // Samedi 19 sept 2026 -> true
    expect(isPatrimoineWeekend(new Date(2026, 8, 19, 10, 0), '')).toBe(true);
    // Dimanche 20 sept 2026 -> true
    expect(isPatrimoineWeekend(new Date(2026, 8, 20, 17, 30), '')).toBe(true);
    // Lundi 21 sept 2026 -> false
    expect(isPatrimoineWeekend(new Date(2026, 8, 21, 9, 0), '')).toBe(false);
    // Hors septembre -> false
    expect(isPatrimoineWeekend(new Date(2026, 11, 11, 12, 0), '')).toBe(false);
  });

  it('supporte le paramètre de test forcePatrimoine=1', () => {
    expect(isPatrimoineWeekend(new Date(2026, 11, 11), '#/rallye?forcePatrimoine=1')).toBe(true);
  });
});
