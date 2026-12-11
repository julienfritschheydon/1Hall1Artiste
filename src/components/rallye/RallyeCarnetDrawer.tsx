/**
 * Tiroir « Carnet d'enquête de Pierre » (les 11 tampons et indices collectés).
 * S'élargit confortablement sur PC (max-w-2xl) et se ferme avec Échap.
 */
import React, { useEffect } from 'react';
import { RALLYE_DIPLOMA_THRESHOLD, RALLYE_STEPS } from '@/data/rallyeData';
import { RallyeStampIcon } from '@/components/rallye/RallyeStamps';

interface RallyeCarnetDrawerProps {
  open: boolean;
  solvedMap: Record<number, boolean>;
  solvedCount: number;
  onClose: () => void;
  onSelectStep: (stepIndex: number) => void;
  onOpenDiploma: () => void;
}

export const RallyeCarnetDrawer: React.FC<RallyeCarnetDrawerProps> = ({
  open,
  solvedMap,
  solvedCount,
  onClose,
  onSelectStep,
  onOpenDiploma,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isUnlocked = solvedCount >= RALLYE_DIPLOMA_THRESHOLD;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Carnet d'enquête de Pierre"
      className="fixed inset-0 z-40 flex items-center justify-center md:p-6"
      style={{ background: 'rgba(26, 33, 56, 0.5)' }}
    >
      <div className="bd-paper w-full h-full md:h-auto md:max-h-[85vh] md:max-w-2xl md:rounded-[26px] md:border-2 md:border-[#1A2138] flex flex-col p-4 overflow-hidden space-y-3">
        <div className="flex items-center justify-between shrink-0">
          <h3 className="text-base font-extrabold">📒 Carnet d'enquête de Pierre</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le carnet"
            className="w-8 h-8 rounded-full bg-white font-extrabold text-sm flex items-center justify-center"
            style={{ border: '2px solid var(--ink)' }}
          >
            ✕
          </button>
        </div>

        <p className="text-xs font-semibold opacity-80 shrink-0">
          Chaque étape débloque un tampon illustré et un indice pour retrouver la maison de l'armateur !
        </p>

        <div className="flex-1 overflow-y-auto rallye-scroll grid grid-cols-1 md:grid-cols-2 gap-2 pr-0.5">
          {RALLYE_STEPS.map((step) => {
            const unlocked = step.questionIndices.every((qi) => Boolean(solvedMap[qi]));
            return (
              <button
                key={step.index}
                type="button"
                onClick={() => {
                  onClose();
                  onSelectStep(step.index);
                }}
                className="bd-card p-2.5 flex items-center gap-2.5 text-left transition-transform hover:-translate-y-0.5"
                style={{
                  background: unlocked ? '#FFFFFF' : '#F8FAFC',
                  opacity: unlocked ? 1 : 0.78,
                }}
              >
                <span
                  className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0"
                  style={{
                    border: unlocked ? '2px solid var(--terra)' : '2px dashed #94A3B8',
                    background: unlocked ? '#FFF7ED' : '#F1F5F9',
                  }}
                >
                  {unlocked ? (
                    <RallyeStampIcon stepIndex={step.index} size={20} color="#EA580C" />
                  ) : (
                    step.index + 1
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold">
                    {step.index + 1}. {step.stampName} · {step.title}
                  </div>
                  <div className="text-[11px] leading-snug opacity-80">
                    {unlocked
                      ? step.clue
                      : 'Indice encore secret — touche pour jouer cette étape !'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenDiploma();
          }}
          className="bd-btn w-full py-2.5 text-xs font-extrabold shrink-0"
          style={{ background: 'var(--gold)' }}
        >
          🏆 Voir mon diplôme (
          {isUnlocked
            ? 'débloqué !'
            : `débloqué dès ${RALLYE_DIPLOMA_THRESHOLD} énigmes · ${solvedCount}/${RALLYE_DIPLOMA_THRESHOLD}`}
          )
        </button>
      </div>
    </div>
  );
};
