/**
 * Écran 3 : Plan BD libre de l'Île Feydeau.
 * - Superpose le vrai plan (/map-feydeau.png) sur la Loire BD et l'île jaune.
 * - 11 étapes librement cliquables (souris, tactile et clavier).
 * - Alerte sécurité Tramway BD automatique sur les étapes 6 et 7.
 * - Guidage GPS réel via proximity.ts + gpsConverter.ts lorsque le GPS est activé.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { IMAGE_PATHS } from '@/constants/imagePaths';
import {
  RALLYE_STEPS,
  resolveRallyePierrePath,
} from '@/data/rallyeData';
import { RallyeCarnetDrawer } from '@/components/rallye/RallyeCarnetDrawer';
import { RallyeStampIcon } from '@/components/rallye/RallyeStamps';
import { gpsToMapCoordinatesAffine } from '@/utils/gpsConverter';
import { calculateDistance, getDirection } from '@/utils/proximity';

interface RallyePlanProps {
  selectedStepIdx: number;
  solvedMap: Record<number, boolean>;
  solvedCount: number;
  completedStepsCount: number;
  isDiplomaUnlocked: boolean;
  gpsEnabled: boolean;
  onSelectStep: (idx: number) => void;
  onPlayStep: (stepIdx: number) => void;
  onOpenSettings: () => void;
  onOpenDiploma: () => void;
  onBackToMap: () => void;
}

const PLAN_SCALE = 0.9;
const MAP_X_SCALE = 308 / 377;
const MAP_Y_SCALE = 540 / 661;
const MAP_OFFSET_X = 26;

function makeBlockRect(x1: number, y1: number, x2: number, y2: number) {
  return {
    x: MAP_OFFSET_X + x1 * MAP_X_SCALE,
    y: y1 * MAP_Y_SCALE,
    w: (x2 - x1) * MAP_X_SCALE,
    h: (y2 - y1) * MAP_Y_SCALE,
  };
}

const ISLAND_RECT = makeBlockRect(46, 30, 334, 636);
const BUILDING_BLOCKS = [
  makeBlockRect(81, 47, 175, 310),
  makeBlockRect(209, 47, 298, 310),
  makeBlockRect(81, 343, 175, 620),
  makeBlockRect(209, 343, 298, 620),
];

function pointsToSvgPath(points: Array<[number, number]>): string {
  if (points.length < 2) return '';
  return points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`)
    .join(' ');
}

export const RallyePlan: React.FC<RallyePlanProps> = ({
  selectedStepIdx,
  solvedMap,
  solvedCount,
  completedStepsCount,
  isDiplomaUnlocked,
  gpsEnabled,
  onSelectStep,
  onPlayStep,
  onOpenSettings,
  onOpenDiploma,
  onBackToMap,
}) => {
  const [carnetOpen, setCarnetOpen] = useState(false);
  const [userGps, setUserGps] = useState<{ latitude: number; longitude: number } | null>(null);

  useEffect(() => {
    if (!gpsEnabled || typeof navigator === 'undefined' || !navigator.geolocation) {
      setUserGps(null);
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setUserGps({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      () => {
        // Repli silencieux sur l'indication statique de l'étape
        setUserGps(null);
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
    );

    return () => {
      try {
        navigator.geolocation.clearWatch(watchId);
      } catch {
        // ignore clearWatch errors
      }
    };
  }, [gpsEnabled]);

  const currentStep = RALLYE_STEPS[selectedStepIdx] ?? RALLYE_STEPS[0];

  const stepPoints = useMemo<Array<[number, number]>>(
    () => RALLYE_STEPS.map((s) => [s.mapPos.x * PLAN_SCALE, s.mapPos.y * PLAN_SCALE]),
    []
  );

  const liveGpsLabel = useMemo(() => {
    if (!userGps) return currentStep.gpsFallbackLabel;
    const dist = Math.round(
      calculateDistance(
        userGps.latitude,
        userGps.longitude,
        currentStep.gps.latitude,
        currentStep.gps.longitude
      )
    );
    if (dist > 3000) return currentStep.gpsFallbackLabel;
    const dir = getDirection(
      userGps.latitude,
      userGps.longitude,
      currentStep.gps.latitude,
      currentStep.gps.longitude
    );
    return dist < 15 ? 'Tu y es !' : `${dist} m · ${dir}`;
  }, [userGps, currentStep]);

  const userMapDot = useMemo(() => {
    if (!userGps) return null;
    const { x, y } = gpsToMapCoordinatesAffine(userGps.latitude, userGps.longitude);
    if (x < 0 || x > 400 || y < 0 || y > 600) return null;
    return { x: x * PLAN_SCALE, y: y * PLAN_SCALE };
  }, [userGps]);

  const handleStepKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelectStep(idx);
    }
  };

  return (
    <div className="bd-paper h-full flex flex-col overflow-hidden relative">
      {/* Barre supérieure */}
      <div
        className="flex items-center justify-between px-2.5 py-2 shrink-0 gap-1.5"
        style={{ background: 'var(--gold)', borderBottom: '2px solid var(--ink)' }}
      >
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onBackToMap}
            aria-label="Retour à la carte principale"
            className="px-2 py-1 rounded-xl bg-white text-xs font-bold whitespace-nowrap shrink-0"
            style={{ border: '2px solid var(--ink)' }}
          >
            ← Carte
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Réglages du rallye"
            className="px-2 py-1 rounded-xl bg-white text-xs font-bold shrink-0"
            style={{ border: '2px solid var(--ink)' }}
          >
            ⚙
          </button>
        </div>

        <span className="text-xs font-extrabold truncate">Plan · Île Feydeau</span>

        <button
          type="button"
          onClick={() => setCarnetOpen(true)}
          className="px-2.5 py-1 rounded-xl text-xs font-extrabold flex items-center gap-1 shrink-0 whitespace-nowrap"
          style={{ background: 'var(--ink)', color: 'var(--gold)' }}
        >
          📒 Carnet ({completedStepsCount}/11)
        </button>
      </div>

      {/* Alerte Tramway BD automatique sur les étapes 6 et 7 */}
      {currentStep.tramwayAlert && (
        <div
          role="alert"
          className="px-3 py-2 flex items-center gap-2.5 shrink-0"
          style={{ background: '#FEF3C7', borderBottom: '2px solid var(--ink)' }}
        >
          <img
            src={resolveRallyePierrePath('tramway')}
            alt="Pierre prévient de faire attention au tramway"
            className="w-16 h-12 rounded-xl object-cover shrink-0"
            style={{ border: '2px solid var(--ink)' }}
          />
          <div className="min-w-0">
            <div className="text-xs font-extrabold" style={{ color: '#DC2626' }}>
              🚋 Attention au tramway !
            </div>
            <div className="text-[11px] font-bold leading-snug">
              On donne la main aux grands avant de traverser le cours Olivier de Clisson !
            </div>
          </div>
        </div>
      )}

      {/* Plan BD interactif */}
      <div className="flex-1 min-h-0 relative" style={{ background: 'var(--loire-water)' }}>
        <svg
          viewBox="0 0 360 540"
          preserveAspectRatio="xMidYMid meet"
          className="w-full h-full block"
          aria-label="Plan BD interactif des 11 étapes sur l'île Feydeau"
        >
          <defs>
            <pattern id="rallyeDotsLoire" width="10" height="10" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.1" fill="#0F766E" opacity="0.16" />
            </pattern>
          </defs>
          <rect width="360" height="540" fill="#5EEAD4" />
          <rect width="360" height="540" fill="url(#rallyeDotsLoire)" />
          <path
            d="M8 95 Q20 87 32 95 T56 95 M306 145 Q318 137 330 145 T354 145 M10 385 Q22 377 34 385 T58 385 M304 440 Q316 432 328 440 T352 440"
            fill="none"
            stroke="#0F766E"
            strokeWidth={2.2}
            strokeLinecap="round"
            opacity={0.6}
          />
          {/* Voilier nantais décoratif sur la Loire */}
          <g transform="translate(304, 246)" aria-hidden="true">
            <path d="M4 26 Q22 30 40 25 L34 34 Q22 36 10 34 Z" fill="#9A3412" stroke="#1A2138" strokeWidth={1.8} strokeLinejoin="round" />
            <line x1="38" y1="25.5" x2="45" y2="21" stroke="#1A2138" strokeWidth={1.8} strokeLinecap="round" />
            <line x1="20" y1="26" x2="20" y2="5" stroke="#1A2138" strokeWidth={1.8} />
            <path d="M20 7 Q32 13 31 24 L20 25 Z" fill="#FFFDF8" stroke="#1A2138" strokeWidth={1.7} />
            <path d="M18 10 Q9 15 10 24.5 L18 25.5 Z" fill="#FEF9C3" stroke="#1A2138" strokeWidth={1.7} />
            <path d="M20 5 L27 6.8 L20 9 Z" fill="#EA580C" stroke="#1A2138" strokeWidth={1.3} />
          </g>

          {/* Silhouette jaune de l'île + îlots */}
          <rect
            x={ISLAND_RECT.x + 3}
            y={ISLAND_RECT.y + 4}
            width={ISLAND_RECT.w}
            height={ISLAND_RECT.h}
            rx={20}
            fill="#1A2138"
            opacity={0.2}
          />
          <rect
            x={ISLAND_RECT.x}
            y={ISLAND_RECT.y}
            width={ISLAND_RECT.w}
            height={ISLAND_RECT.h}
            rx={20}
            fill="#FDE68A"
            stroke="#1A2138"
            strokeWidth={2.5}
          />
          {BUILDING_BLOCKS.map((bl, idx) => (
            <g key={idx}>
              <rect x={bl.x + 2.5} y={bl.y + 2.5} width={bl.w} height={bl.h} rx={3} fill="#1A2138" opacity={0.14} />
              <rect x={bl.x} y={bl.y} width={bl.w} height={bl.h} rx={3} fill="#FFFDF8" />
            </g>
          ))}

          {/* Vrai plan de l'Île Feydeau fusionné en mode multiply pour laisser transparaître la Loire et l'île jaune BD */}
          <image
            href={IMAGE_PATHS.MAPS.FEYDEAU_PLAN}
            x="26"
            y="0"
            width="308"
            height="540"
            opacity="0.96"
            style={{ mixBlendMode: 'multiply' }}
          />

          {/* Tracé complet en pointillés + progression en terracotta */}
          <path
            d={pointsToSvgPath(stepPoints)}
            fill="none"
            stroke="#1A2138"
            strokeWidth={2.5}
            strokeDasharray="4 7"
            strokeLinecap="round"
            opacity={0.35}
          />
          <path
            d={pointsToSvgPath(stepPoints.slice(0, selectedStepIdx + 1))}
            fill="none"
            stroke="#EA580C"
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Position GPS réelle de la famille (si sur l'île) */}
          {userMapDot && (
            <g transform={`translate(${userMapDot.x.toFixed(1)}, ${userMapDot.y.toFixed(1)})`}>
              <circle r={11} fill="#0F766E" opacity={0.25} />
              <circle r={5.5} fill="#0F766E" stroke="#FFFFFF" strokeWidth={2} />
            </g>
          )}

          {/* Les 11 pastilles librement cliquables */}
          {stepPoints.map((pt, i) => {
            const step = RALLYE_STEPS[i];
            const stepDone = step.questionIndices.every((qi) => Boolean(solvedMap[qi]));
            const isSelected = i === selectedStepIdx;
            return (
              <g
                key={step.index}
                role="button"
                tabIndex={0}
                aria-label={`Étape ${i + 1} : ${step.title}${stepDone ? ' (terminée)' : ''}`}
                aria-pressed={isSelected}
                onClick={() => onSelectStep(i)}
                onKeyDown={(e) => handleStepKeyDown(e, i)}
                className="focus:outline-none focus-visible:outline focus-visible:outline-2"
                style={{ cursor: 'pointer' }}
                transform={`translate(${pt[0].toFixed(1)}, ${pt[1].toFixed(1)})`}
              >
                {isSelected ? (
                  <>
                    <circle r={27} fill="#EA580C" opacity={0.2} stroke="#EA580C" strokeWidth={2} strokeDasharray="5 4" />
                    <circle r={15} fill="#EA580C" stroke="#1A2138" strokeWidth={2.5} />
                    <text y={5} textAnchor="middle" fontSize={14} fontWeight={800} fill="#FFFFFF">
                      {stepDone ? '✓' : i + 1}
                    </text>
                  </>
                ) : stepDone ? (
                  <>
                    <circle r={12} fill="#0D9488" stroke="#FFFFFF" strokeWidth={2} />
                    <text y={4} textAnchor="middle" fontSize={11} fontWeight={800} fill="#FFFFFF">
                      ✓
                    </text>
                  </>
                ) : (
                  <>
                    <circle r={11} fill={i === 10 ? '#FACC15' : '#FFFFFF'} stroke="#1A2138" strokeWidth={2} />
                    <text y={4} textAnchor="middle" fontSize={10} fontWeight={800} fill="#1A2138">
                      {i === 10 ? '★' : i + 1}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>

        <div
          className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-bold pointer-events-none"
          style={{ background: 'rgba(255, 251, 240, 0.92)', border: '1.5px solid var(--ink)' }}
        >
          Touche n'importe quelle étape !
        </div>

        {gpsEnabled && (
          <div
            className="absolute bottom-2 right-2 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold flex items-center gap-1"
            style={{
              background: 'var(--ink)',
              color: 'var(--gold)',
              border: '1.5px solid var(--gold)',
            }}
          >
            🧭 {liveGpsLabel}
          </div>
        )}
      </div>

      {/* Fiche basse compacte de l'étape sélectionnée */}
      <div
        className="p-3 space-y-2 shrink-0"
        style={{ background: 'var(--paper)', borderTop: '2px solid var(--ink)' }}
      >
        <div className="flex items-center gap-2.5">
          <span
            className="w-11 h-11 rounded-full flex items-center justify-center shrink-0"
            style={{
              background: '#FFF7ED',
              border: '2px solid var(--terra)',
              boxShadow: 'inset 0 0 0 2px #FFF, inset 0 0 0 3px rgba(234, 88, 12, 0.45)',
            }}
          >
            <RallyeStampIcon stepIndex={selectedStepIdx} size={22} color="#EA580C" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-extrabold" style={{ color: 'var(--terra)' }}>
              Étape {selectedStepIdx + 1} · {currentStep.title}
            </div>
            <div className="text-[11px] font-bold leading-snug" style={{ color: 'var(--loire-deep)' }}>
              🧭 {currentStep.cap}
            </div>
            <div className="text-[11px] font-semibold leading-snug opacity-85">
              <strong>Cherche :</strong> {currentStep.find}
            </div>
          </div>
          <div className="flex gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onSelectStep(Math.max(0, selectedStepIdx - 1))}
              disabled={selectedStepIdx === 0}
              aria-label="Étape précédente"
              className="w-7 h-7 rounded-lg bg-white text-xs font-bold disabled:opacity-40"
              style={{ border: '1.5px solid var(--ink)' }}
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => onSelectStep(Math.min(RALLYE_STEPS.length - 1, selectedStepIdx + 1))}
              disabled={selectedStepIdx === RALLYE_STEPS.length - 1}
              aria-label="Étape suivante"
              className="w-7 h-7 rounded-lg bg-white text-xs font-bold disabled:opacity-40"
              style={{ border: '1.5px solid var(--ink)' }}
            >
              ▶
            </button>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onPlayStep(selectedStepIdx)}
            className="bd-btn flex-1 py-2.5 text-white text-sm font-extrabold"
            style={{ background: 'var(--terra)' }}
          >
            Jouer l'étape {selectedStepIdx + 1} ({currentStep.questionIndices.length} énigme
            {currentStep.questionIndices.length > 1 ? 's' : ''}) →
          </button>
          {isDiplomaUnlocked && (
            <button
              type="button"
              onClick={onOpenDiploma}
              className="bd-btn px-3 py-2.5 text-xs font-extrabold"
              style={{ background: 'var(--gold)' }}
            >
              🏆 Diplôme
            </button>
          )}
        </div>
      </div>

      <RallyeCarnetDrawer
        open={carnetOpen}
        solvedMap={solvedMap}
        solvedCount={solvedCount}
        onClose={() => setCarnetOpen(false)}
        onSelectStep={(idx) => onPlayStep(idx)}
        onOpenDiploma={onOpenDiploma}
      />
    </div>
  );
};
