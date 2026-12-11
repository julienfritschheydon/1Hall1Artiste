import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RallyeStatsAdmin } from '@/components/admin/RallyeStatsAdmin';
import {
  buildRallyeStatsCsv,
  resetRallyeStatSession,
  trackRallyeStat,
  type RallyeStatsReport,
} from '@/services/rallyeStatsService';

const SAMPLE_REPORT: RallyeStatsReport = {
  range: '30',
  totals: {
    started: 20,
    completed: 14,
    diplomaDownloaded: 11,
    detourArtist: 8,
    settingsDuo: 16,
    settingsVoice: 15,
    settingsGps: 12,
  },
  ranks: {
    'Mousse Explorateur': 1,
    'Matelot Intrépide': 4,
    'Capitaine de Feydeau': 6,
  },
  questions: Array.from({ length: 17 }, (_, i) => ({
    id: i + 1,
    solved: i === 0 ? 18 : 10,
    helped: i === 14 ? 6 : 1,
    skipped: i === 14 ? 2 : 0,
  })),
  daily: [
    {
      date: '2026-12-11',
      started: 12,
      completed: 9,
      diplomaDownloaded: 7,
      detourArtist: 5,
    },
  ],
  generatedAt: '2026-12-11T10:00:00.000Z',
};

describe('rallyeStatsService & RallyeStatsAdmin', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('dédoublonne un même événement par partie et réinitialise sur nouvelle partie', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));

    expect(trackRallyeStat({ event: 'started', duo: true, voice: true, gps: false })).toBe(true);
    expect(trackRallyeStat({ event: 'started', duo: true, voice: true, gps: false })).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    resetRallyeStatSession();
    expect(trackRallyeStat({ event: 'started', duo: true, voice: true, gps: false })).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('ne lève jamais d erreur en cas d échec réseau (mode hors-ligne)', () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    expect(() => trackRallyeStat({ event: 'enigma_solved', questionId: 3 })).not.toThrow();
  });

  it('génère un CSV UTF-8 avec BOM complet pour le bilan Patrimoine', () => {
    const csv = buildRallyeStatsCsv(SAMPLE_REPORT);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Totaux;Parties démarrées;20');
    expect(csv).toContain('Totaux;Détours vers artistes/événements;8');
    expect(csv).toContain('Énigme 1;18;1;0');
    expect(csv).toContain('Énigme 17;10;1;0');
    expect(csv).toContain('2026-12-11;12;9;7;5');
  });

  it('affiche les KPIs, le taux de complétion et l entonnoir dans RallyeStatsAdmin', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(SAMPLE_REPORT), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );

    render(<RallyeStatsAdmin />);

    expect(await screen.findByText('20')).toBeInTheDocument();
    expect(screen.getByText(/70 %/)).toBeInTheDocument();
    expect(screen.getByText('11')).toBeInTheDocument();
    expect(screen.getByText('2026-12-11')).toBeInTheDocument();
    expect(screen.getByText('Q1')).toBeInTheDocument();
    expect(screen.getByText('Q17')).toBeInTheDocument();
  });
});
