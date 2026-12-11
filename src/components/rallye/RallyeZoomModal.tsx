/**
 * Modale de zoom photo plein écran (s'élargit jusqu'à max-w-2xl sur PC).
 * Supporte aussi l'interaction directe pour le jeu des 5 erreurs (Q15 Option B)
 * ainsi que la fermeture clavier avec Échap.
 */
import React, { useEffect } from 'react';
import { SPOT_ANOMALIES } from '@/data/rallyeData';
import type { SpotTapPoint } from '@/types/rallye';
import { shouldOfferSpotReveal } from '@/utils/rallyeSpotHitTest';

export interface RallyeZoomState {
  src: string;
  caption: string;
  isSpot?: boolean;
}

interface RallyeZoomModalProps {
  zoom: RallyeZoomState | null;
  onClose: () => void;
  // Props optionnelles pour le mode interactif Q15
  spotsFound?: number[];
  spotMiss?: SpotTapPoint | null;
  spotMissOnCurrent?: number;
  currentSpotIndex?: number;
  solved?: boolean;
  onTapSpot?: (ev: React.MouseEvent<HTMLDivElement>) => void;
  onRevealSpot?: () => void;
}

export const RallyeZoomModal: React.FC<RallyeZoomModalProps> = ({
  zoom,
  onClose,
  spotsFound = [],
  spotMiss = null,
  spotMissOnCurrent = 0,
  currentSpotIndex = -1,
  solved = false,
  onTapSpot,
  onRevealSpot,
}) => {
  useEffect(() => {
    if (!zoom) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoom, onClose]);

  if (!zoom) return null;

  const isSpot = Boolean(zoom.isSpot);
  const headerText =
    isSpot && currentSpotIndex >= 0
      ? `Défi #${currentSpotIndex + 1} : ${SPOT_ANOMALIES[currentSpotIndex].prompt}`
      : zoom.caption;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Zoom sur la photo"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6"
      style={{ background: 'rgba(15, 23, 42, 0.94)' }}
    >
      <div className="w-full max-w-2xl h-full max-h-[820px] flex flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-3 text-white">
          <span className="text-xs sm:text-sm font-extrabold leading-snug">
            {headerText}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le zoom"
            className="w-9 h-9 rounded-full bg-white text-[#1A2138] font-extrabold text-sm shrink-0 flex items-center justify-center"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 min-h-0 flex items-center justify-center">
          <div
            onClick={isSpot ? onTapSpot : undefined}
            className={`relative max-h-full w-full rounded-2xl overflow-hidden select-none ${
              isSpot ? 'cursor-crosshair' : ''
            }`}
            style={{ border: '2px solid #FFFFFF' }}
          >
            <img
              src={zoom.src}
              alt={headerText}
              className="w-full max-h-[70vh] object-contain block pointer-events-none mx-auto bg-slate-900"
            />
            {isSpot &&
              spotsFound.map((idx) => {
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
                    }}
                  >
                    ✓
                  </span>
                );
              })}
            {isSpot && spotMiss && (
              <span
                className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold text-white pointer-events-none"
                style={{
                  left: `${spotMiss.x}%`,
                  top: `${spotMiss.y}%`,
                  background: 'rgba(234, 88, 12, 0.88)',
                  border: '2px solid #FFFFFF',
                }}
              >
                ✕
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          {isSpot ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-amber-300">
                {spotsFound.length}/5 trouvées
              </span>
              {shouldOfferSpotReveal(spotMissOnCurrent) && !solved && onRevealSpot && (
                <button
                  type="button"
                  onClick={onRevealSpot}
                  className="px-3 py-1.5 rounded-lg text-xs font-extrabold text-[#1A2138]"
                  style={{ background: '#5EEAD4' }}
                >
                  💡 Montrer
                </button>
              )}
            </div>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-extrabold"
            style={{ background: 'var(--gold)', color: 'var(--ink)' }}
          >
            Fermer le zoom
          </button>
        </div>
      </div>
    </div>
  );
};
