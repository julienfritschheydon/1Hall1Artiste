/**
 * Feuille de victoire BD affichée à la résolution d'une énigme :
 * - Tampon encré animé (fin d'étape) + confettis légers.
 * - Nouvel indice ajouté au Carnet.
 * - Carte « Au programme, tout près » reliée aux vrais événements du festival via useData().
 */
import React, { useMemo } from 'react';
import Confetti from 'react-confetti';
import { useNavigate } from 'react-router-dom';
import { RallyeStampIcon } from '@/components/rallye/RallyeStamps';
import { resolveRallyePierrePath } from '@/data/rallyeData';
import { useData } from '@/hooks/useData';
import { setRallyeDetourReturn } from '@/hooks/useRallyeProgress';
import { trackRallyeStat } from '@/services/rallyeStatsService';
import type { RallyeQuestion, RallyeStep } from '@/types/rallye';
import { isPatrimoineWeekend } from '@/utils/patrimoineDates';

interface RallyeVictorySheetProps {
  question: RallyeQuestion;
  step: RallyeStep;
  helped: boolean;
  lastInStep: boolean;
  isLastQuestion: boolean;
  onReplay: () => void;
  onNext: () => void;
}

export const RallyeVictorySheet: React.FC<RallyeVictorySheetProps> = ({
  question,
  step,
  helped,
  lastInStep,
  isLastQuestion,
  onReplay,
  onNext,
}) => {
  const navigate = useNavigate();
  const { getEventsByLocationId } = useData();

  const nearbyEvent = useMemo(() => {
    // Les expositions/concerts ne sont ouverts que le 3e week-end de septembre (Journées du Patrimoine).
    if (!lastInStep || !isPatrimoineWeekend()) return null;
    for (const locId of step.nearbyLocationIds) {
      const evs = getEventsByLocationId(locId);
      if (evs.length > 0) return evs[0];
    }
    return null;
  }, [lastInStep, step.nearbyLocationIds, getEventsByLocationId]);

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={helped ? 'Réponse révélée par Pierre' : 'Bonne réponse'}
      className="absolute inset-0 flex items-end z-30"
      style={{ background: 'rgba(26, 33, 56, 0.45)' }}
    >
      {lastInStep && !prefersReducedMotion && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <Confetti
            width={440}
            height={780}
            numberOfPieces={55}
            recycle={false}
            colors={['#14B8A6', '#FACC15', '#EA580C', '#0F766E']}
          />
        </div>
      )}

      <div
        className="w-full p-4 space-y-2.5 rounded-t-[26px] relative z-10"
        style={{ background: 'var(--paper)', borderTop: '2.5px solid var(--ink)' }}
      >
        <div className="flex items-center gap-3">
          <img
            src={resolveRallyePierrePath('bravo')}
            alt="Pierre te félicite"
            className="rounded-2xl object-cover shrink-0"
            style={{
              width: 72,
              height: 72,
              border: '2px solid var(--ink)',
              boxShadow: '2.5px 2.5px 0 var(--gold)',
            }}
          />
          <div className="min-w-0 flex-1">
            <div
              className="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold mb-0.5"
              style={{ background: 'var(--gold)', border: '1.5px solid var(--ink)' }}
            >
              {helped
                ? 'Coup de pouce de Pierre !'
                : lastInStep
                  ? `Tampon « ${step.stampName} » gagné !`
                  : `Énigme ${question.id} réussie !`}
            </div>
            <div className="text-base font-extrabold leading-tight" style={{ color: 'var(--terra)' }}>
              {helped ? 'Voici le secret !' : lastInStep ? 'Bravo, matelot !' : 'Bonne réponse !'}
            </div>
            <p className="text-xs font-semibold leading-snug mt-0.5">{question.explain}</p>
          </div>
          {lastInStep && (
            <div
              className="anim-stamp w-14 h-14 rounded-full flex flex-col items-center justify-center shrink-0"
              style={{
                border: '2.5px solid var(--terra)',
                background: '#FFF7ED',
                boxShadow: 'inset 0 0 0 2px #FFF, inset 0 0 0 3px rgba(234, 88, 12, 0.45)',
              }}
            >
              <RallyeStampIcon stepIndex={step.index} size={22} color="#EA580C" />
              <span
                className="text-[8px] font-extrabold mt-0.5 uppercase tracking-tight"
                style={{ color: 'var(--terra)' }}
              >
                {step.stampName}
              </span>
            </div>
          )}
        </div>

        {lastInStep && (
          <div
            className="p-2.5 rounded-2xl text-xs font-semibold"
            style={{ background: 'var(--loire-soft)', border: '2px solid var(--ink)' }}
          >
            📒 <strong>Nouvel indice Carnet :</strong> {step.clue}
          </div>
        )}

        {lastInStep && nearbyEvent && (
          <button
            type="button"
            onClick={() => {
              trackRallyeStat({ event: 'detour_artist' }, `detour_step_${step.index}`);
              setRallyeDetourReturn({
                stepIndex: step.index,
                questionIndex: question.id - 1,
                solved: true,
              });
              navigate(`/map?event=${encodeURIComponent(nearbyEvent.id)}&fromRallye=1`);
            }}
            className="w-full p-2 rounded-2xl flex items-center justify-between gap-2 text-left transition-transform hover:scale-[1.01]"
            style={{ background: 'var(--gold-soft)', border: '2px solid var(--ink)' }}
          >
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase" style={{ color: 'var(--terra)' }}>
                Au programme, tout près
              </div>
              <div className="text-xs font-bold truncate">
                {nearbyEvent.title}
                {nearbyEvent.time ? ` · ${nearbyEvent.time}` : ''}
              </div>
            </div>
            <span className="font-bold shrink-0">›</span>
          </button>
        )}

        <div className="flex gap-2 pt-0.5">
          <button
            type="button"
            onClick={onReplay}
            className="bd-btn px-3 py-2.5 bg-white text-xs font-bold"
          >
            Rejouer
          </button>
          <button
            type="button"
            onClick={onNext}
            className="bd-btn flex-1 py-2.5 text-sm font-bold"
            style={{ background: 'var(--ink)', color: 'var(--gold)' }}
          >
            {isLastQuestion
              ? "Terminer l'aventure →"
              : lastInStep
                ? `Étape ${step.index + 2} sur le plan →`
                : `Énigme ${question.id + 1} →`}
          </button>
        </div>
      </div>
    </div>
  );
};
