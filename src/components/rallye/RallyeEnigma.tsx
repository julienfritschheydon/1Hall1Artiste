/**
 * Écran 4 : Les 17 Énigmes — 1 seul écran fluide par énigme (observation + photo zoomable + question + réponse)
 * suivi de la feuille de victoire BD.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RallyeSpotGame } from '@/components/rallye/RallyeSpotGame';
import {
  RallyeArtView,
  SailboatProgressBar,
} from '@/components/rallye/RallyeStamps';
import { RallyeVictorySheet } from '@/components/rallye/RallyeVictorySheet';
import { RallyeZoomModal, type RallyeZoomState } from '@/components/rallye/RallyeZoomModal';
import {
  buildRallyeSpokenQuestion,
  RALLYE_MAX_WRONG_BEFORE_REVEAL,
  RALLYE_QUESTIONS,
  RALLYE_STEPS,
  RALLYE_TOTAL_QUESTIONS,
  resolveRallyePhotoPath,
  SPOT_ANOMALIES,
  SPOT_VICTORY_PAUSE_MS,
} from '@/data/rallyeData';
import type { RallyeSettings, SpotTapPoint } from '@/types/rallye';
import { evaluateSpotTap, getCurrentSpotIndex } from '@/utils/rallyeSpotHitTest';

/** Photos verticales ou détails serrés qui doivent rester entiers sans recadrage. */
const CONTAIN_INLINE_PHOTO_IDS = new Set([1, 4, 11, 12, 17]);

interface RallyeEnigmaProps {
  questionIndex: number;
  initialSolved?: boolean;
  settings: RallyeSettings;
  isSpeaking: boolean;
  onSpeak: (text: string, clipIds?: string | string[]) => void;
  onStopVoice: () => void;
  onSolved: (questionIndex: number, helped: boolean) => void;
  onSkip: (questionIndex: number) => void;
  onBackToPlan: () => void;
  onNextAfterVictory: () => void;
}

export const RallyeEnigma: React.FC<RallyeEnigmaProps> = ({
  questionIndex,
  initialSolved = false,
  settings,
  isSpeaking,
  onSpeak,
  onStopVoice,
  onSolved,
  onSkip,
  onBackToPlan,
  onNextAfterVictory,
}) => {
  const question = RALLYE_QUESTIONS[questionIndex] ?? RALLYE_QUESTIONS[0];
  const step = RALLYE_STEPS[question.stepIndex] ?? RALLYE_STEPS[0];

  const [wrongs, setWrongs] = useState<Array<number | string>>([]);
  const [multiSel, setMultiSel] = useState<number[]>([]);
  const [hintOpen, setHintOpen] = useState(false);
  const [solved, setSolved] = useState(initialSolved);
  const [helped, setHelped] = useState(false);
  const [zoom, setZoom] = useState<RallyeZoomState | null>(null);

  // État dédié à Q15 Option B (Chasse aux 5 erreurs)
  const [spotsFound, setSpotsFound] = useState<number[]>([]);
  const [spotMiss, setSpotMiss] = useState<SpotTapPoint | null>(null);
  const [spotMissOnCurrent, setSpotMissOnCurrent] = useState(0);
  const [spotFeedback, setSpotFeedback] = useState('');

  const missTimerRef = useRef<number | null>(null);
  const victoryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setWrongs([]);
    setMultiSel([]);
    setHintOpen(false);
    setSolved(initialSolved);
    setHelped(false);
    setZoom(null);
    setSpotsFound([]);
    setSpotMiss(null);
    setSpotMissOnCurrent(0);
    setSpotFeedback('');
    onStopVoice();

    return () => {
      if (missTimerRef.current !== null) window.clearTimeout(missTimerRef.current);
      if (victoryTimerRef.current !== null) window.clearTimeout(victoryTimerRef.current);
    };
  }, [questionIndex, initialSolved, onStopVoice]);

  const pct = Math.round(((questionIndex + (solved ? 1 : 0)) / RALLYE_TOTAL_QUESTIONS) * 100);
  const lastInStep = step.questionIndices[step.questionIndices.length - 1] === questionIndex;
  const isLastQuestion = questionIndex === RALLYE_TOTAL_QUESTIONS - 1;
  const currentSpotIndex = getCurrentSpotIndex(spotsFound, SPOT_ANOMALIES.length);

  const questionSpeechText = useMemo(() => {
    if (question.kind === 'spot') {
      if (currentSpotIndex >= 0) {
        return `${question.look} ${question.q} Défi numéro ${currentSpotIndex + 1} : ${SPOT_ANOMALIES[currentSpotIndex].prompt}`;
      }
      return `${question.look} ${question.q}`;
    }
    return `${question.look} ${buildRallyeSpokenQuestion(question)}`;
  }, [question, currentSpotIndex]);

  const audioClipIds = useMemo(() => {
    if (question.kind === 'spot') return undefined;
    const pad = String(question.id).padStart(2, '0');
    return [`q${pad}_obs`, `q${pad}_q`];
  }, [question.id, question.kind]);

  const handleReplay = () => {
    setWrongs([]);
    setMultiSel([]);
    setHintOpen(false);
    setSolved(false);
    setHelped(false);
    setSpotsFound([]);
    setSpotMiss(null);
    setSpotMissOnCurrent(0);
    setSpotFeedback('');
  };

  const handlePickOption = (idx: number) => {
    if (solved || typeof question.ok !== 'number') return;
    if (idx === question.ok) {
      setSolved(true);
      onStopVoice();
      onSolved(questionIndex, false);
    } else if (!wrongs.includes(idx)) {
      setWrongs((prev) => [...prev, idx]);
    }
  };

  const handleToggleMulti = (idx: number) => {
    if (solved) return;
    setMultiSel((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
    );
  };

  const handleValidateMulti = () => {
    if (solved || multiSel.length === 0 || !Array.isArray(question.ok)) return;
    const expected = [...question.ok].sort((a, b) => a - b).join(',');
    const actual = [...multiSel].sort((a, b) => a - b).join(',');
    if (expected === actual) {
      setSolved(true);
      onStopVoice();
      onSolved(questionIndex, false);
    } else {
      setWrongs((prev) => [...prev, `multi-${prev.length}`]);
      setMultiSel([]);
    }
  };

  const handlePierreHelps = () => {
    setHelped(true);
    setSolved(true);
    onStopVoice();
    onSolved(questionIndex, true);
  };

  const handleSpotTap = (ev: React.MouseEvent<HTMLDivElement>) => {
    if (solved) return;
    const rect = ev.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const tap: SpotTapPoint = {
      x: ((ev.clientX - rect.left) / rect.width) * 100,
      y: ((ev.clientY - rect.top) / rect.height) * 100,
    };

    const result = evaluateSpotTap(tap, SPOT_ANOMALIES, spotsFound);
    if (result.hit) {
      const nextFound = [...spotsFound, result.anomalyIndex];
      const foundAnomaly = SPOT_ANOMALIES[result.anomalyIndex];
      setSpotsFound(nextFound);
      setSpotMiss(null);
      setSpotMissOnCurrent(0);
      setSpotFeedback(
        result.outOfOrder
          ? `Super œil ! #${result.anomalyIndex + 1} : ${foundAnomaly.label}`
          : `Bravo ! ${foundAnomaly.label}`
      );
      if (nextFound.length === SPOT_ANOMALIES.length) {
        victoryTimerRef.current = window.setTimeout(() => {
          setZoom(null);
          setSolved(true);
          onStopVoice();
          onSolved(questionIndex, false);
        }, SPOT_VICTORY_PAUSE_MS);
      }
    } else {
      setSpotMiss(tap);
      setSpotMissOnCurrent((c) => c + 1);
      setSpotFeedback('Pas tout à fait ici ! Zoome ou relis le défi de Pierre.');
      if (missTimerRef.current !== null) window.clearTimeout(missTimerRef.current);
      missTimerRef.current = window.setTimeout(() => {
        setSpotMiss(null);
      }, 650);
    }
  };

  const handleRevealCurrentSpot = () => {
    const idx = getCurrentSpotIndex(spotsFound, SPOT_ANOMALIES.length);
    if (idx < 0) return;
    const nextFound = [...spotsFound, idx];
    setSpotsFound(nextFound);
    setSpotMiss(null);
    setSpotMissOnCurrent(0);
    setSpotFeedback(`Pierre te montre : ${SPOT_ANOMALIES[idx].label}`);
    if (nextFound.length === SPOT_ANOMALIES.length) {
      setZoom(null);
      setHelped(true);
      setSolved(true);
      onStopVoice();
      onSolved(questionIndex, true);
    }
  };

  const openPhotoZoom = (photoKey: string, caption = 'Observe bien les détails !') => {
    setZoom({ src: resolveRallyePhotoPath(photoKey), caption, isSpot: false });
  };

  const openSpotZoom = () => {
    const cap =
      currentSpotIndex >= 0
        ? `Défi #${currentSpotIndex + 1} : ${SPOT_ANOMALIES[currentSpotIndex].prompt}`
        : '5/5 trouvées !';
    setZoom({ src: resolveRallyePhotoPath('q18_5erreurs'), caption: cap, isSpot: true });
  };

  const renderAnswerArea = () => {
    if (question.kind === 'spot') {
      return (
        <RallyeSpotGame
          spotsFound={spotsFound}
          spotMiss={spotMiss}
          spotMissOnCurrent={spotMissOnCurrent}
          spotFeedback={spotFeedback}
          solved={solved}
          onTapPhoto={handleSpotTap}
          onOpenZoom={openSpotZoom}
          onRevealCurrent={handleRevealCurrentSpot}
        />
      );
    }

    if (question.kind === 'iron_direct') {
      return (
        <div className="grid grid-cols-2 gap-2.5">
          {question.opts.map((opt, idx) => {
            const w = wrongs.includes(idx);
            const r = solved && idx === question.ok;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => handlePickOption(idx)}
                className={`bd-btn py-3.5 px-3 flex flex-col items-center justify-center relative ${
                  w ? 'anim-shake' : ''
                }`}
                style={{
                  background: w ? 'var(--terra-soft)' : r ? 'var(--ok-soft)' : opt.tint,
                }}
              >
                {(w || r) && (
                  <span
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold text-white"
                    style={{
                      border: '2px solid var(--ink)',
                      background: w ? 'var(--terra)' : 'var(--ok)',
                    }}
                  >
                    {w ? '✕' : '✓'}
                  </span>
                )}
                <span className="w-1.5 h-1.5 rounded-full absolute top-2 left-2 opacity-35" style={{ background: 'var(--ink)' }} />
                <span className="w-1.5 h-1.5 rounded-full absolute bottom-2 right-2 opacity-35" style={{ background: 'var(--ink)' }} />
                <span className="font-serif text-2xl font-black tracking-widest leading-none" style={{ color: 'var(--ink)' }}>
                  {opt.letters}
                </span>
                <span className="text-[11px] font-bold opacity-65 mt-1">{opt.label}</span>
              </button>
            );
          })}
        </div>
      );
    }

    if (question.kind === 'plaque_rows') {
      return (
        <div className="space-y-2 pt-0.5">
          {question.opts.map((opt, idx) => {
            const w = wrongs.includes(idx);
            const r = solved && idx === question.ok;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => handlePickOption(idx)}
                className={`rallye-plaque-row bd-btn w-full py-2.5 px-5 flex items-center justify-between gap-3 relative ${
                  w ? 'anim-shake' : ''
                }`}
                style={{
                  background: w ? 'var(--terra-soft)' : r ? 'var(--ok-soft)' : '#FEF9C3',
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full opacity-45 shrink-0" style={{ background: 'var(--ink)' }} />
                <span className="font-serif text-base font-extrabold tracking-wide text-center flex-1" style={{ color: 'var(--ink)' }}>
                  {opt.label}
                </span>
                {w || r ? (
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold text-white shrink-0"
                    style={{
                      border: '2px solid var(--ink)',
                      background: w ? 'var(--terra)' : 'var(--ok)',
                    }}
                  >
                    {w ? '✕' : '✓'}
                  </span>
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full opacity-45 shrink-0" style={{ background: 'var(--ink)' }} />
                )}
              </button>
            );
          })}
        </div>
      );
    }

    if (question.kind === 'multi') {
      return (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            {question.opts.map((opt, idx) => {
              const selected = multiSel.includes(idx);
              const isImg = opt.art?.type === 'bd' || opt.art?.type === 'photo';
              return (
                <button
                  key={opt.label}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleToggleMulti(idx)}
                  className="bd-btn p-2 flex flex-col items-center gap-1.5 relative text-center"
                  style={{ background: selected ? 'var(--loire-tint)' : '#FFFFFF' }}
                >
                  <span
                    className="absolute top-2 right-2 w-6 h-6 rounded-md flex items-center justify-center text-xs font-extrabold text-white z-10"
                    style={{
                      border: '2px solid var(--ink)',
                      background: selected ? 'var(--loire)' : '#FFFFFF',
                    }}
                  >
                    {selected ? '✓' : ''}
                  </span>
                  {opt.art && (
                    <div
                      className={`w-full h-28 rounded-xl ${isImg ? 'overflow-hidden p-0' : 'p-1'}`}
                      style={{
                        background: selected ? '#FFFFFF' : opt.tint,
                        border: '2px solid var(--ink)',
                      }}
                    >
                      <RallyeArtView art={opt.art} alt={opt.label} />
                    </div>
                  )}
                  <div className="text-sm font-extrabold leading-tight">{opt.label}</div>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={multiSel.length === 0}
            onClick={handleValidateMulti}
            className="bd-btn w-full py-2.5 text-sm font-extrabold text-white disabled:opacity-70"
            style={{ background: multiSel.length > 0 ? 'var(--terra)' : '#94A3B8' }}
          >
            Valider mes choix ({multiSel.length})
          </button>
        </div>
      );
    }

    if (question.kind === 'rows') {
      return (
        <div className="space-y-2.5">
          {question.opts.map((opt, idx) => {
            const w = wrongs.includes(idx);
            const r = solved && idx === question.ok;
            const isImg = opt.art?.type === 'bd' || opt.art?.type === 'photo';
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => handlePickOption(idx)}
                className={`bd-btn w-full p-2.5 flex items-center gap-3 text-left ${
                  w ? 'anim-shake' : ''
                }`}
                style={{
                  background: w ? 'var(--terra-soft)' : r ? 'var(--ok-soft)' : '#FFFFFF',
                }}
              >
                {opt.art && (
                  <div
                    className={`rounded-xl ${isImg ? 'overflow-hidden p-0' : 'p-1'} shrink-0`}
                    style={{
                      width: 96,
                      height: 84,
                      background: opt.tint,
                      border: '2px solid var(--ink)',
                    }}
                  >
                    <RallyeArtView art={opt.art} alt={opt.label} />
                  </div>
                )}
                <div className="flex-1 text-[13px] font-extrabold leading-snug">{opt.label}</div>
                {(w || r) && (
                  <span
                    className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold text-white shrink-0"
                    style={{
                      border: '2px solid var(--ink)',
                      background: w ? 'var(--terra)' : 'var(--ok)',
                    }}
                  >
                    {w ? '✕' : '✓'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      );
    }

    // Photos plein cadre (Q2 Pirates, Q5 Éole) : la photo remplit tout le carré avec pastille n° discrète
    if (question.kind === 'photo') {
      return (
        <div className="grid grid-cols-2 gap-2.5">
          {question.opts.map((opt, idx) => {
            const w = wrongs.includes(idx);
            const r = solved && idx === question.ok;
            const centerLast = question.opts.length === 3 && idx === 2;
            return (
              <button
                key={opt.label}
                type="button"
                aria-label={opt.label}
                onClick={() => handlePickOption(idx)}
                className={`rallye-photo-card bd-btn p-0 overflow-hidden aspect-square relative block ${
                  centerLast ? 'col-span-2 w-[calc(50%-0.3125rem)] mx-auto' : 'w-full'
                } ${w ? 'anim-shake' : ''}`}
                style={{
                  background: w ? 'var(--terra-soft)' : r ? 'var(--ok-soft)' : '#FFFFFF',
                }}
              >
                {opt.art?.type === 'photo' && (
                  <img
                    src={resolveRallyePhotoPath(opt.art.src)}
                    alt={opt.label}
                    className="w-full h-full object-cover block"
                  />
                )}
                <span
                  className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-xs font-extrabold"
                  style={{
                    background: 'var(--gold)',
                    color: 'var(--ink)',
                    border: '2px solid var(--ink)',
                  }}
                >
                  {idx + 1}
                </span>
                {(w || r) && (
                  <span
                    className="absolute top-2 right-2 w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold text-white z-10"
                    style={{
                      border: '2px solid var(--ink)',
                      background: w ? 'var(--terra)' : 'var(--ok)',
                    }}
                  >
                    {w ? '✕' : '✓'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      );
    }

    // Grille 2 colonnes (grid : plaques Q1, dessins BD, continents, photos Q16)
    const isPlaqueGrid = question.opts.every((o) => o.art?.type === 'plaque');
    const compactGrid = Boolean(question.inlinePair || question.inlinePhoto);
    return (
      <div className="rallye-grid-wrap grid grid-cols-2 gap-2.5">
        {question.opts.map((opt, idx) => {
          const w = wrongs.includes(idx);
          const r = solved && idx === question.ok;
          const centerLast = question.opts.length === 3 && idx === 2;
          const isImg = opt.art?.type === 'bd' || opt.art?.type === 'photo';
          return (
            <button
              key={opt.label}
              type="button"
              aria-label={isPlaqueGrid ? opt.label : undefined}
              onClick={() => handlePickOption(idx)}
              className={`rallye-grid-btn bd-btn p-2 flex flex-col items-center gap-1.5 relative ${
                centerLast ? 'col-span-2 w-[calc(50%-0.3125rem)] mx-auto' : 'w-full'
              } ${w ? 'anim-shake' : ''}`}
              style={{
                background: w ? 'var(--terra-soft)' : r ? 'var(--ok-soft)' : '#FFFFFF',
              }}
            >
              {(w || r) && (
                <span
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold text-white z-10"
                  style={{
                    border: '2px solid var(--ink)',
                    background: w ? 'var(--terra)' : 'var(--ok)',
                  }}
                >
                  {w ? '✕' : '✓'}
                </span>
              )}
              {opt.art && (
                <div
                  className={`w-full ${
                    isPlaqueGrid
                      ? 'rallye-grid-art-plaque h-24 p-0'
                      : compactGrid
                        ? 'rallye-grid-art-compact h-28'
                        : 'h-32'
                  } rounded-xl ${isImg ? 'overflow-hidden p-0' : isPlaqueGrid ? '' : 'p-1'} shrink-0`}
                  style={
                    isPlaqueGrid
                      ? undefined
                      : {
                          background: opt.tint,
                          border: '2px solid var(--ink)',
                        }
                  }
                >
                  <RallyeArtView art={opt.art} alt={opt.label} />
                </div>
              )}
              {!isPlaqueGrid && (
                <span className="text-xs sm:text-sm font-extrabold leading-tight text-center px-1">
                  {opt.label}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  const inlinePhotoHeight = question.id === 1 || question.id === 17 ? 'h-44' : 'h-36';
  const useContain = CONTAIN_INLINE_PHOTO_IDS.has(question.id);

  return (
    <div className="bd-paper h-full flex flex-col relative overflow-hidden">
      {/* Header ultra-compact : croix retour + barre de progression */}
      <div
        className="px-3 py-2 flex items-center gap-2.5 shrink-0"
        style={{ background: 'var(--loire)', borderBottom: '2px solid var(--ink)' }}
      >
        <button
          type="button"
          onClick={onBackToPlan}
          aria-label="Retour au plan"
          title="Retour au plan"
          className="w-8 h-8 rounded-full bg-white text-sm font-extrabold flex items-center justify-center shrink-0"
          style={{ border: '2px solid var(--ink)' }}
        >
          ✕
        </button>
        <div className="flex-1 min-w-0">
          <SailboatProgressBar pct={pct} />
        </div>
      </div>

      {/* Corps 1 seul écran */}
      <div className="rallye-enigma-body p-3 flex-1 overflow-y-auto rallye-scroll flex flex-col gap-2.5">
        <div className="rallye-enigma-card bd-card px-3 py-2.5 space-y-1.5 shrink-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold"
                  style={{ background: 'var(--gold-soft)', border: '1.5px solid var(--ink)' }}
                >
                  👀 Étape {step.index + 1}
                </span>
                {settings.duo && (
                  <span className="text-[10px] font-bold" style={{ color: 'var(--loire-deep)' }}>
                    🤝{' '}
                    {questionIndex % 2 === 0
                      ? "L'adulte lit, l'enfant touche"
                      : "L'enfant cherche, l'adulte aide"}
                  </span>
                )}
              </div>
              <p className="rallye-enigma-look text-xs font-medium leading-snug opacity-85">{question.look}</p>
              <h2 className="rallye-enigma-q text-[15px] font-extrabold leading-snug">{question.q}</h2>
            </div>

            {settings.voice && (
              <button
                type="button"
                onClick={() => onSpeak(questionSpeechText, audioClipIds)}
                aria-label={isSpeaking ? 'Arrêter la lecture audio' : "Écouter l'énigme"}
                title={isSpeaking ? 'Stop' : 'Écouter'}
                className={`${
                  isSpeaking ? 'px-2.5' : 'w-10'
                } h-10 rounded-xl text-sm font-extrabold flex items-center justify-center gap-1 whitespace-nowrap shrink-0`}
                style={{
                  border: '2px solid var(--ink)',
                  background: isSpeaking ? 'var(--terra)' : 'var(--gold)',
                  color: isSpeaking ? '#FFFFFF' : 'var(--ink)',
                  boxShadow: '2px 2px 0 var(--ink)',
                }}
              >
                {isSpeaking ? (
                  <>
                    <span className="wave-bar" />
                    <span className="text-xs">Stop</span>
                  </>
                ) : (
                  '🔊'
                )}
              </button>
            )}
          </div>

          {question.inlinePhoto && (
            <button
              type="button"
              onClick={() => openPhotoZoom(question.inlinePhoto!, 'Observe bien les détails !')}
              className={`${
                question.id === 1 || question.id === 17
                  ? 'rallye-inline-photo-tall'
                  : 'rallye-inline-photo'
              } w-full ${inlinePhotoHeight} rounded-xl overflow-hidden relative block bg-stone-200`}
              style={{ border: '2px solid var(--ink)' }}
            >
              <img
                src={resolveRallyePhotoPath(question.inlinePhoto)}
                alt={`Détail patrimoine — ${step.title}`}
                className={`w-full h-full ${useContain ? 'object-contain' : 'object-cover'} block`}
              />
              <span
                className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold"
                style={{
                  background: 'rgba(255, 251, 240, 0.94)',
                  border: '1.5px solid var(--ink)',
                }}
              >
                🔍 Agrandir
              </span>
            </button>
          )}

          {question.inlinePair && (
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              {question.inlinePair.map((key, idx) => {
                const labels = question.inlinePairLabels ?? ['Autrefois', "Aujourd'hui"];
                const hCls = question.id === 13 ? 'h-24' : 'h-20';
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => openPhotoZoom(key, labels[idx])}
                    className="rounded-xl overflow-hidden block"
                    style={{ border: '1.5px solid var(--ink)' }}
                  >
                    <img
                      src={resolveRallyePhotoPath(key)}
                      alt={labels[idx]}
                      className={`rallye-inline-pair-img w-full ${hCls} object-cover block`}
                    />
                    <div
                      className="text-[10px] font-extrabold text-center py-0.5"
                      style={{
                        background: idx === 0 ? 'var(--gold-soft)' : 'var(--loire-tint)',
                      }}
                    >
                      {labels[idx]} 🔍
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Zone de réponse */}
        {renderAnswerArea()}

        {/* Feedback doux + anti-blocage après 2 erreurs */}
        {wrongs.length > 0 && !solved && (
          <div
            role="status"
            className="p-2.5 rounded-2xl text-xs font-bold flex flex-wrap items-center justify-between gap-2"
            style={{
              background: 'var(--terra-soft)',
              border: '2px solid var(--terra)',
              color: 'var(--terra)',
            }}
          >
            <span>Pas tout à fait ! Essaie encore.</span>
            {wrongs.length >= RALLYE_MAX_WRONG_BEFORE_REVEAL && (
              <button
                type="button"
                onClick={handlePierreHelps}
                className="px-2.5 py-1 rounded-xl text-xs font-extrabold text-white"
                style={{ background: 'var(--ink)' }}
              >
                💡 Pierre me souffle
              </button>
            )}
          </div>
        )}

        {/* Pied de page : Indice anti-spoiler + Passer */}
        <div className="mt-auto pt-1 flex items-center justify-between gap-2">
          <div>
            {hintOpen ? (
              <div
                className="p-2 rounded-xl text-xs font-semibold"
                style={{ background: 'var(--gold-soft)', border: '1.5px dashed var(--ink)' }}
              >
                💡 {question.hint}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setHintOpen(true)}
                className="text-xs font-extrabold underline"
                style={{ color: 'var(--loire-deep)' }}
              >
                🔍 Un indice de Pierre
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => onSkip(questionIndex)}
            className="text-xs font-bold opacity-65 hover:opacity-100 underline shrink-0"
          >
            Passer →
          </button>
        </div>
      </div>

      {/* Modale Zoom plein écran (normale ou interactive Q15) */}
      <RallyeZoomModal
        zoom={zoom}
        onClose={() => setZoom(null)}
        spotsFound={spotsFound}
        spotMiss={spotMiss}
        spotMissOnCurrent={spotMissOnCurrent}
        currentSpotIndex={currentSpotIndex}
        solved={solved}
        onTapSpot={handleSpotTap}
        onRevealSpot={handleRevealCurrentSpot}
      />

      {/* Feuille de victoire */}
      {solved && (
        <RallyeVictorySheet
          question={question}
          step={step}
          helped={helped}
          lastInStep={lastInStep}
          isLastQuestion={isLastQuestion}
          onReplay={handleReplay}
          onNext={onNextAfterVictory}
        />
      )}
    </div>
  );
};
