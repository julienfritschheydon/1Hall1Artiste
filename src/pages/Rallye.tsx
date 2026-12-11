/**
 * Page principale du Rallye BD « À l'abordage de l'île Feydeau » (/rallye).
 * - Plein écran mobile (100dvh, 0-scroll, sans BottomNavigation).
 * - Cadre centré « Carnet BD » sur tablette / PC (>= 768px) pour préserver les proportions.
 */
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import '@/components/rallye/RallyeTheme.css';
import { RallyeDiploma } from '@/components/rallye/RallyeDiploma';
import { RallyeEnigma } from '@/components/rallye/RallyeEnigma';
import { RallyeFinish } from '@/components/rallye/RallyeFinish';
import { RallyePlan } from '@/components/rallye/RallyePlan';
import { RallyeSettingsScreen } from '@/components/rallye/RallyeSettings';
import { RallyeWelcome } from '@/components/rallye/RallyeWelcome';
import { RALLYE_QUESTIONS, RALLYE_STEPS } from '@/data/rallyeData';
import { usePierreVoice } from '@/hooks/usePierreVoice';
import {
  clearRallyeDetourReturn,
  getRallyeDetourReturn,
  useRallyeProgress,
} from '@/hooks/useRallyeProgress';
import { analytics } from '@/services/firebaseAnalytics';
import { resetRallyeStatSession, trackRallyeStat } from '@/services/rallyeStatsService';
import type { RallyeResumableScreen, RallyeScreen } from '@/types/rallye';

const Rallye: React.FC = () => {
  const navigate = useNavigate();
  const {
    progress,
    solvedCount,
    completedStepsCount,
    isDiplomaUnlocked,
    hasStarted,
    activeCrewName,
    markSolved,
    markSkipped,
    updateSettings,
    setCrewIdx,
    setCustomCrewName,
    setLastStepIdx,
    setResumeLocation,
    resetProgress,
  } = useRallyeProgress();

  const voice = usePierreVoice();

  // Calcule l'écran d'ouverture exact :
  // 1. Retour d'un détour artiste/événement -> revient directement sur la feuille de victoire de l'énigme.
  // 2. Partie déjà commencée -> reprend directement où on s'était arrêté (sans repasser par l'accueil).
  // 3. Première visite -> écran d'accueil de Pierre.
  const [initialLaunch] = useState(() => {
    const detour = getRallyeDetourReturn();
    if (detour) {
      clearRallyeDetourReturn();
      return {
        screen: 'enigma' as RallyeScreen,
        questionIdx: detour.questionIndex,
        solved: detour.solved,
      };
    }
    if (hasStarted) {
      return {
        screen: (progress.lastScreen || 'plan') as RallyeScreen,
        questionIdx: progress.lastQuestionIdx ?? 0,
        solved: false,
      };
    }
    return {
      screen: 'welcome' as RallyeScreen,
      questionIdx: 0,
      solved: false,
    };
  });

  const [screen, setScreen] = useState<RallyeScreen>(initialLaunch.screen);
  const [activeQuestionIdx, setActiveQuestionIdx] = useState<number>(initialLaunch.questionIdx);
  const [resumeEnigmaSolved, setResumeEnigmaSolved] = useState<boolean>(initialLaunch.solved);

  useEffect(() => {
    analytics.trackFeatureUse('rallye_open', {
      solvedCount,
      hasStarted,
    });
  }, []);

  const navigateScreen = (next: RallyeScreen, nextQuestionIdx?: number) => {
    voice.stop();
    setResumeEnigmaSolved(false);
    setScreen(next);
    if (next === 'plan' || next === 'enigma' || next === 'finish' || next === 'diploma') {
      setResumeLocation(next as RallyeResumableScreen, nextQuestionIdx ?? activeQuestionIdx);
    }
  };

  const handleBackToMap = () => {
    voice.stop();
    navigate('/map');
  };

  const handlePlayStep = (stepIndex: number) => {
    const step = RALLYE_STEPS[stepIndex] ?? RALLYE_STEPS[0];
    setLastStepIdx(step.index);
    // Ouvre la première énigme non encore résolue de l'étape, sinon la première
    const firstUnsolved = step.questionIndices.find((qi) => !progress.solvedMap[qi]);
    const targetQ = firstUnsolved ?? step.questionIndices[0];
    setActiveQuestionIdx(targetQ);
    navigateScreen('enigma', targetQ);
  };

  const handleEnigmaSolved = (questionIndex: number, helped: boolean) => {
    markSolved(questionIndex);
    setResumeLocation('enigma', questionIndex);
    const questionId = questionIndex + 1;
    analytics.trackFeatureUse('rallye_enigma_solved', {
      questionId,
      helped,
    });
    trackRallyeStat({
      event: helped ? 'enigma_helped' : 'enigma_solved',
      questionId,
    });
  };

  const handleEnigmaSkip = (questionIndex: number) => {
    markSkipped(questionIndex);
    const questionId = questionIndex + 1;
    analytics.trackFeatureUse('rallye_enigma_skipped', {
      questionId,
    });
    trackRallyeStat({
      event: 'enigma_skipped',
      questionId,
    });
    if (questionIndex < RALLYE_QUESTIONS.length - 1) {
      const nextQ = RALLYE_QUESTIONS[questionIndex + 1];
      setLastStepIdx(nextQ.stepIndex);
      setActiveQuestionIdx(questionIndex + 1);
      setResumeEnigmaSolved(false);
      setResumeLocation('enigma', questionIndex + 1);
    } else {
      trackRallyeStat({ event: 'completed' });
      navigateScreen('finish');
    }
  };

  const handleNextAfterVictory = () => {
    const q = RALLYE_QUESTIONS[activeQuestionIdx];
    const step = RALLYE_STEPS[q.stepIndex];
    const lastInStep = step.questionIndices[step.questionIndices.length - 1] === activeQuestionIdx;

    if (activeQuestionIdx === RALLYE_QUESTIONS.length - 1) {
      trackRallyeStat({ event: 'completed' });
      navigateScreen('finish');
      return;
    }

    if (lastInStep) {
      setLastStepIdx(Math.min(RALLYE_STEPS.length - 1, q.stepIndex + 1));
      navigateScreen('plan');
    } else {
      const nextIdx = activeQuestionIdx + 1;
      setActiveQuestionIdx(nextIdx);
      setResumeEnigmaSolved(false);
      setResumeLocation('enigma', nextIdx);
    }
  };

  const handleReset = () => {
    clearRallyeDetourReturn();
    resetRallyeStatSession();
    resetProgress();
    setActiveQuestionIdx(0);
    navigateScreen('welcome');
  };

  return (
    <div className="rallye-desktop-backdrop min-h-[100dvh] w-full md:flex md:items-center md:justify-center md:py-4 md:px-4">
      <main
        aria-label="Rallye BD À l'abordage de l'île Feydeau"
        className="rallye-theme w-full h-[100dvh] md:max-w-[440px] md:h-[min(850px,calc(100vh-32px))] md:rounded-[28px] md:border-[2.5px] md:border-[#1A2138] md:shadow-[0_24px_60px_rgba(26,33,56,0.22)] overflow-hidden relative bg-[#FFFBF0]"
      >
        {screen === 'welcome' && (
          <RallyeWelcome
            hasStarted={hasStarted}
            solvedCount={solvedCount}
            onBackToMap={handleBackToMap}
            onStart={() => navigateScreen('settings')}
            onResumePlan={() => navigateScreen('plan')}
          />
        )}

        {screen === 'settings' && (
          <RallyeSettingsScreen
            settings={progress.settings}
            onToggle={(key) => updateSettings({ [key]: !progress.settings[key] })}
            onBack={() => navigateScreen('welcome')}
            onContinue={() => {
              trackRallyeStat({
                event: 'started',
                duo: progress.settings.duo,
                voice: progress.settings.voice,
                gps: progress.settings.gps,
              });
              navigateScreen('plan');
            }}
          />
        )}

        {screen === 'plan' && (
          <RallyePlan
            selectedStepIdx={progress.lastStepIdx}
            solvedMap={progress.solvedMap}
            solvedCount={solvedCount}
            completedStepsCount={completedStepsCount}
            isDiplomaUnlocked={isDiplomaUnlocked}
            gpsEnabled={progress.settings.gps}
            onSelectStep={setLastStepIdx}
            onPlayStep={handlePlayStep}
            onOpenSettings={() => navigateScreen('settings')}
            onOpenDiploma={() => navigateScreen('diploma')}
            onBackToMap={handleBackToMap}
          />
        )}

        {screen === 'enigma' && (
          <RallyeEnigma
            questionIndex={activeQuestionIdx}
            initialSolved={resumeEnigmaSolved}
            settings={progress.settings}
            isSpeaking={voice.isSpeaking}
            onSpeak={voice.speak}
            onStopVoice={voice.stop}
            onSolved={handleEnigmaSolved}
            onSkip={handleEnigmaSkip}
            onBackToPlan={() => navigateScreen('plan')}
            onNextAfterVictory={handleNextAfterVictory}
          />
        )}

        {screen === 'finish' && (
          <RallyeFinish
            solvedCount={solvedCount}
            onOpenDiploma={() => navigateScreen('diploma')}
            onBackToPlan={() => navigateScreen('plan')}
            onBackToMap={handleBackToMap}
          />
        )}

        {screen === 'diploma' && (
          <RallyeDiploma
            solvedCount={solvedCount}
            crewIdx={progress.crewIdx}
            customCrewName={progress.customCrewName}
            activeCrewName={activeCrewName}
            onSelectCrew={setCrewIdx}
            onChangeCustomCrewName={setCustomCrewName}
            onBack={() => navigateScreen(solvedCount >= 17 ? 'finish' : 'plan')}
            onReset={handleReset}
          />
        )}
      </main>
    </div>
  );
};

export default Rallye;
