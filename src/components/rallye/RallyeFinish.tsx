/**
 * Écran 5 : Fin d'aventure & célébration 100 % positive.
 */
import React from 'react';
import {
  getRallyeRank,
  RALLYE_DIPLOMA_THRESHOLD,
  RALLYE_STEPS,
  resolveRallyePierrePath,
} from '@/data/rallyeData';
import { RallyeStampIcon } from '@/components/rallye/RallyeStamps';

const STAMP_ROTATIONS = [-7, 5, -4, 8, -6, 4, -8, 5, -5, 7, -3] as const;

interface RallyeFinishProps {
  solvedCount: number;
  onOpenDiploma: () => void;
  onBackToPlan: () => void;
  onBackToMap: () => void;
}

export const RallyeFinish: React.FC<RallyeFinishProps> = ({
  solvedCount,
  onOpenDiploma,
  onBackToPlan,
  onBackToMap,
}) => {
  const displayScore = Math.max(RALLYE_DIPLOMA_THRESHOLD, solvedCount);

  return (
    <div className="rallye-finish-root bd-paper h-full flex flex-col p-4 overflow-y-auto rallye-scroll text-center gap-3">
      <div
        className="inline-block mx-auto px-3 py-1 rounded-full text-xs font-extrabold"
        style={{ background: 'var(--gold)', border: '2px solid var(--ink)' }}
      >
        🎉 Enquête résolue !
      </div>

      <div
        className="rallye-finish-hero bd-card overflow-hidden mx-auto w-full max-w-[300px] sm:max-w-[320px] shrink-0"
        style={{ background: '#F6EEDF' }}
      >
        <img
          src={resolveRallyePierrePath('diplome')}
          alt="Pierre célèbre la fin du rallye"
          className="w-full h-auto block"
        />
      </div>

      <h2 className="rallye-finish-title text-2xl font-extrabold leading-tight" style={{ color: 'var(--terra)' }}>
        Pierre embarque !
      </h2>

      <div className="rallye-finish-card bd-card p-3.5 text-sm leading-relaxed font-medium">
        C'est bien le nom de l'armateur : <strong>Guillaume Grou</strong>, au Temple du Goût ! Grâce
        à toi, Pierre part découvrir le monde.
      </div>

      <div className="flex flex-wrap justify-center gap-1.5 py-1">
        {RALLYE_STEPS.map((step, i) => (
          <span
            key={step.index}
            title={step.stampName}
            className="rallye-finish-stamp w-9 h-9 rounded-full flex items-center justify-center"
            style={{
              border: '2px solid var(--terra)',
              background: '#FFF7ED',
              boxShadow: 'inset 0 0 0 1.5px #FFF, inset 0 0 0 2.5px rgba(234, 88, 12, 0.4)',
              transform: `rotate(${STAMP_ROTATIONS[i] ?? 0}deg)`,
            }}
          >
            <RallyeStampIcon stepIndex={i} size={18} color="#EA580C" />
          </span>
        ))}
      </div>

      <div
        className="rallye-finish-rank p-3 rounded-2xl text-xs font-bold"
        style={{ background: 'var(--loire-tint)', border: '2px solid var(--ink)' }}
      >
        Rang obtenu : <strong>{getRallyeRank(displayScore)}</strong> !
      </div>

      <div className="mt-auto pt-1 space-y-2">
        <button
          type="button"
          onClick={onOpenDiploma}
          className="rallye-finish-cta bd-btn w-full py-3.5 text-white text-base font-extrabold"
          style={{ background: 'var(--terra)' }}
        >
          Voir &amp; télécharger mon diplôme →
        </button>
        <div className="text-[10.5px] font-semibold opacity-75">
          Un parcours conçu par la <strong>Direction du Patrimoine et de l'Archéologie</strong> ·
          Ville de Nantes
        </div>
        <div className="flex items-center justify-center gap-4 text-xs font-bold">
          <button type="button" onClick={onBackToPlan} className="underline">
            Retour au plan
          </button>
          <button type="button" onClick={onBackToMap} className="underline">
            Retour à la carte
          </button>
        </div>
      </div>
    </div>
  );
};
