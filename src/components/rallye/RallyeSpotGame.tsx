/**
 * Mini-jeu Q15 (Option B) : Chasse guidée aux 5 erreurs, 1 erreur à la fois.
 * - Zéro cercle affiché avant découverte.
 * - Tolérance doigts généreuse (11.5 % cible / 10 % hors ordre) via rallyeSpotHitTest.ts.
 * - Bouton « 💡 Montrer » après 3 ratés + zoom plein écran interactif.
 */
import React from 'react';
import { resolveRallyePhotoPath, SPOT_ANOMALIES } from '@/data/rallyeData';
import type { SpotTapPoint } from '@/types/rallye';
import { getCurrentSpotIndex, shouldOfferSpotReveal } from '@/utils/rallyeSpotHitTest';

interface RallyeSpotGameProps {
  spotsFound: number[];
  spotMiss: SpotTapPoint | null;
  spotMissOnCurrent: number;
  spotFeedback: string;
  solved: boolean;
  onTapPhoto: (ev: React.MouseEvent<HTMLDivElement>) => void;
  onOpenZoom: () => void;
  onRevealCurrent: () => void;
}

export const RallyeSpotGame: React.FC<RallyeSpotGameProps> = ({
  spotsFound,
  spotMiss,
  spotMissOnCurrent,
  spotFeedback,
  solved,
  onTapPhoto,
  onOpenZoom,
  onRevealCurrent,
}) => {
  const curIdx = getCurrentSpotIndex(spotsFound, SPOT_ANOMALIES.length);
  const curTarget = curIdx >= 0 ? SPOT_ANOMALIES[curIdx] : null;
  const challengeNum = curIdx + 1;

  return (
    <div className="space-y-2">
      {curTarget && (
        <div
          className="p-2.5 rounded-2xl text-xs font-semibold leading-snug flex items-start gap-2"
          style={{ background: 'var(--gold-soft)', border: '2px solid var(--ink)' }}
        >
          <span
            className="px-1.5 py-0.5 rounded-lg text-[10px] font-extrabold text-white shrink-0"
            style={{ background: 'var(--terra)' }}
          >
            Défi #{challengeNum}
          </span>
          <span>{curTarget.prompt}</span>
        </div>
      )}

      <div
        onClick={onTapPhoto}
        role="group"
        aria-label="Photo des façades n°7 et n°8 allée Duguay-Trouin — touche une erreur"
        className="rallye-spot-photo bd-card overflow-hidden relative bg-slate-900 cursor-crosshair select-none w-full"
        style={{ aspectRatio: '4 / 3' }}
      >
        <img
          src={resolveRallyePhotoPath('q18_5erreurs')}
          alt="Façades n°7 et n°8 allée Duguay-Trouin — jeu des 5 erreurs"
          className="w-full h-full object-cover block pointer-events-none"
        />

        {spotsFound.map((idx) => {
          const sp = SPOT_ANOMALIES[idx];
          return (
            <span
              key={sp.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold text-white pointer-events-none anim-stamp"
              style={{
                left: `${sp.x}%`,
                top: `${sp.y}%`,
                background: '#0D9488',
                border: '2.5px solid #FFFFFF',
                boxShadow: '0 0 0 2px #1A2138',
              }}
            >
              ✓
            </span>
          );
        })}

        {spotMiss && (
          <span
            className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold text-white pointer-events-none"
            style={{
              left: `${spotMiss.x}%`,
              top: `${spotMiss.y}%`,
              background: 'rgba(234, 88, 12, 0.85)',
              border: '2px solid #FFFFFF',
            }}
          >
            ✕
          </span>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenZoom();
          }}
          className="absolute bottom-1.5 right-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold"
          style={{
            background: 'rgba(255, 251, 240, 0.95)',
            border: '1.5px solid var(--ink)',
          }}
        >
          🔍 Agrandir
        </button>
      </div>

      <div className="bd-card p-2 flex items-center justify-between gap-2">
        <div
          className="text-[11px] font-extrabold leading-tight"
          style={{
            color: spotFeedback.startsWith('Pas') ? 'var(--terra)' : 'var(--loire-deep)',
          }}
        >
          {spotFeedback || "Touche l'erreur sur la photo !"}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {shouldOfferSpotReveal(spotMissOnCurrent) && !solved && (
            <button
              type="button"
              onClick={onRevealCurrent}
              className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold text-white"
              style={{ background: 'var(--ink)' }}
            >
              💡 Montrer
            </button>
          )}
          {Array.from({ length: SPOT_ANOMALIES.length }, (_, i) => {
            const done = spotsFound.includes(i);
            return (
              <span
                key={i}
                title={done ? SPOT_ANOMALIES[i].label : `Défi #${i + 1}`}
                className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold"
                style={{
                  border: '1.5px solid var(--ink)',
                  background: done ? 'var(--loire)' : 'var(--paper)',
                  color: done ? '#FFFFFF' : 'var(--ink)',
                }}
              >
                {done ? '★' : i + 1}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
};
