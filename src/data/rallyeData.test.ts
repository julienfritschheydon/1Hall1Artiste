import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { locations } from '@/data/locations';
import {
  buildRallyeSpokenQuestion,
  getRallyeRank,
  RALLYE_CREWS,
  RALLYE_DIPLOMA_THRESHOLD,
  RALLYE_QUESTIONS,
  RALLYE_STEPS,
  RALLYE_TOTAL_QUESTIONS,
  SPOT_ANOMALIES,
} from '@/data/rallyeData';
import type { PierrePosture } from '@/types/rallye';

const PUBLIC_RALLYE_DIR = path.resolve(process.cwd(), 'public', 'images', 'rallye');

describe('rallyeData — intégrité des 11 étapes, 17 énigmes et 63 assets', () => {
  it('définit exactement 11 étapes et 17 énigmes reliées de façon bijective', () => {
    expect(RALLYE_STEPS).toHaveLength(11);
    expect(RALLYE_QUESTIONS).toHaveLength(RALLYE_TOTAL_QUESTIONS);
    expect(RALLYE_TOTAL_QUESTIONS).toBe(17);

    const coveredQuestionIndices = RALLYE_STEPS.flatMap((s) => s.questionIndices);
    expect(coveredQuestionIndices).toHaveLength(17);
    expect(new Set(coveredQuestionIndices).size).toBe(17);

    RALLYE_QUESTIONS.forEach((q, qi) => {
      expect(q.id).toBe(qi + 1);
      const parentStep = RALLYE_STEPS[q.stepIndex];
      expect(parentStep).toBeDefined();
      expect(parentStep.questionIndices).toContain(qi);
    });
  });

  it('fournit un indice non vide et une explication pour 17/17 énigmes', () => {
    RALLYE_QUESTIONS.forEach((q) => {
      expect(q.look.trim().length).toBeGreaterThan(10);
      expect(q.q.trim().length).toBeGreaterThan(5);
      expect(q.hint.trim().length).toBeGreaterThan(10);
      expect(q.explain.trim().length).toBeGreaterThan(10);

      if (q.kind === 'spot') {
        expect(q.ok).toBeNull();
      } else if (q.kind === 'multi') {
        expect(Array.isArray(q.ok)).toBe(true);
        (q.ok as number[]).forEach((idx) => {
          expect(idx).toBeGreaterThanOrEqual(0);
          expect(idx).toBeLessThan(q.opts.length);
        });
      } else {
        expect(typeof q.ok).toBe('number');
        expect(q.ok as number).toBeGreaterThanOrEqual(0);
        expect(q.ok as number).toBeLessThan(q.opts.length);
      }
    });
  });

  it('active l alerte sécurité Tramway uniquement sur les étapes 6 et 7 (index 5 et 6)', () => {
    const tramIndices = RALLYE_STEPS.filter((s) => s.tramwayAlert).map((s) => s.index);
    expect(tramIndices).toEqual([5, 6]);
  });

  it('référence uniquement des nearbyLocationIds existants dans locations.ts', () => {
    const validIds = new Set(locations.map((loc) => loc.id));
    RALLYE_STEPS.forEach((step) => {
      expect(step.nearbyLocationIds.length).toBeGreaterThan(0);
      step.nearbyLocationIds.forEach((id) => {
        expect(validIds.has(id)).toBe(true);
      });
    });
  });

  it('définit 5 anomalies valides dans [0..100] pour Q15', () => {
    expect(SPOT_ANOMALIES).toHaveLength(5);
    SPOT_ANOMALIES.forEach((spot) => {
      expect(spot.x).toBeGreaterThanOrEqual(0);
      expect(spot.x).toBeLessThanOrEqual(100);
      expect(spot.y).toBeGreaterThanOrEqual(0);
      expect(spot.y).toBeLessThanOrEqual(100);
      expect(spot.label.length).toBeGreaterThan(3);
      expect(spot.prompt.length).toBeGreaterThan(10);
    });
  });

  it('vérifie que 100 % des fichiers images référencés existent sur disque dans public/images/rallye/', () => {
    // 5 postures de Pierre
    const postures: PierrePosture[] = ['accueil', 'indice', 'bravo', 'diplome', 'tramway'];
    postures.forEach((posture) => {
      expect(fs.existsSync(path.join(PUBLIC_RALLYE_DIR, 'pierre', `${posture}.webp`))).toBe(true);
    });

    // Logo officiel Ville de Nantes / Patrimoine
    expect(fs.existsSync(path.join(PUBLIC_RALLYE_DIR, 'logo-patrimoine.png'))).toBe(true);

    // 3 vignettes de réglages
    ['bd_set_duo', 'bd_set_voice', 'bd_set_gps'].forEach((key) => {
      expect(fs.existsSync(path.join(PUBLIC_RALLYE_DIR, 'bd', `${key}.webp`))).toBe(true);
    });

    // Toutes les photos PDF et vignettes BD utilisées par les 17 énigmes
    const pdfKeys = new Set<string>();
    const bdKeys = new Set<string>();

    RALLYE_QUESTIONS.forEach((q) => {
      if (q.obsPhoto) pdfKeys.add(q.obsPhoto);
      if (q.inlinePhoto) pdfKeys.add(q.inlinePhoto);
      q.obsGrid?.forEach((k) => pdfKeys.add(k));
      q.obsPair?.forEach((k) => pdfKeys.add(k));
      q.inlinePair?.forEach((k) => pdfKeys.add(k));
      q.opts.forEach((opt) => {
        if (opt.art?.type === 'photo') pdfKeys.add(opt.art.src);
        if (opt.art?.type === 'bd') bdKeys.add(opt.art.src);
      });
    });

    expect(pdfKeys.size).toBe(22);
    expect(bdKeys.size).toBe(32);

    pdfKeys.forEach((key) => {
      expect(fs.existsSync(path.join(PUBLIC_RALLYE_DIR, 'pdf', `${key}.webp`))).toBe(true);
    });
    bdKeys.forEach((key) => {
      expect(fs.existsSync(path.join(PUBLIC_RALLYE_DIR, 'bd', `${key}.webp`))).toBe(true);
    });
  });

  it('calcule correctement les grades bienveillants et propose 4 équipages', () => {
    expect(RALLYE_CREWS).toHaveLength(4);
    expect(getRallyeRank(0)).toBe('Mousse Explorateur');
    expect(getRallyeRank(RALLYE_DIPLOMA_THRESHOLD - 1)).toBe('Mousse Explorateur');
    expect(getRallyeRank(RALLYE_DIPLOMA_THRESHOLD)).toBe('Matelot Intrépide');
    expect(getRallyeRank(14)).toBe('Matelot Intrépide');
    expect(getRallyeRank(15)).toBe('Capitaine de Feydeau');
    expect(getRallyeRank(17)).toBe('Capitaine de Feydeau');
  });

  it('utilise systématiquement « quai Turenne » et jamais « allée Turenne »', () => {
    const allTexts = [
      ...RALLYE_STEPS.flatMap((s) => [s.title, s.clue, s.find, s.cap, s.pierre]),
      ...RALLYE_QUESTIONS.flatMap((q) => [q.look, q.q, q.hint, q.explain]),
    ];
    allTexts.forEach((text) => {
      expect(text.toLowerCase()).not.toContain('allée turenne');
    });
    expect(allTexts.some((t) => t.toLowerCase().includes('quai turenne'))).toBe(true);
  });

  it('génère des choix parlés naturels et concis sans répétitions robotiques', () => {
    expect(buildRallyeSpokenQuestion(RALLYE_QUESTIONS[0])).toContain('Choix 1, 2, 3 ou 4.');
    expect(buildRallyeSpokenQuestion(RALLYE_QUESTIONS[1])).toContain('Choisis le pirate 1, 2, 3 ou 4.');
    expect(buildRallyeSpokenQuestion(RALLYE_QUESTIONS[4])).toContain('Choix 1, 2 ou 3.');
    expect(buildRallyeSpokenQuestion(RALLYE_QUESTIONS[2])).toContain(
      "Des fruits et des fleurs, des pièces d'or, des épis de blé, ou des coquillages ?"
    );
    RALLYE_QUESTIONS.forEach((q) => {
      expect(buildRallyeSpokenQuestion(q)).not.toContain('Choix 1 :');
    });
  });
});
