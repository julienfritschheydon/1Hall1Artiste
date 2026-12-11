/**
 * Points d'entrée du Rallye BD depuis la page Carte de 1Hall1Artiste :
 * 1. RallyeMapBadgeButton : bouton rond permanent dans la colonne gauche de MapHeader.
 * 2. RallyeFirstVisitBanner : bannière découverte fermable (✕, persistée dans localStorage).
 */
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { RALLYE_TOTAL_QUESTIONS, resolveRallyePierrePath } from '@/data/rallyeData';
import {
  dismissRallyeBanner,
  getRallyeDetourReturn,
  isRallyeBannerDismissed,
  loadRallyeProgress,
} from '@/hooks/useRallyeProgress';
import { analytics } from '@/services/firebaseAnalytics';

export const RallyeMapBadgeButton: React.FC = () => {
  const navigate = useNavigate();
  const [solvedCount] = useState<number>(() => Object.keys(loadRallyeProgress().solvedMap).length);

  const handleOpen = () => {
    analytics.trackFeatureUse('rallye_open_from_map', { source: 'header_badge', solvedCount });
    navigate('/rallye');
  };

  return (
    <button
      type="button"
      onClick={handleOpen}
      aria-label={
        solvedCount > 0
          ? `Reprendre le rallye enfant (${solvedCount} sur ${RALLYE_TOTAL_QUESTIONS})`
          : "Ouvrir le rallye BD enfant de l'île Feydeau"
      }
      title="Rallye BD · À l'abordage !"
      className="relative flex items-center justify-center h-10 w-10 rounded-full border-2 border-[#1A2138] bg-[#FACC15] shadow-[2px_2px_0_#1A2138] transition-transform duration-150 hover:scale-105 active:translate-y-0.5 overflow-visible"
    >
      <img
        src={resolveRallyePierrePath('accueil')}
        alt="Pierre le mousse"
        className="w-full h-full object-cover object-top rounded-full"
      />
      <span
        className="absolute -bottom-1.5 -right-1.5 px-1 rounded-full text-[9px] font-extrabold leading-tight text-white border border-[#1A2138]"
        style={{ background: solvedCount > 0 ? '#0D9488' : '#EA580C' }}
      >
        {solvedCount > 0 ? `${solvedCount}/${RALLYE_TOTAL_QUESTIONS}` : 'BD'}
      </span>
    </button>
  );
};

interface RallyeFirstVisitBannerProps {
  visible: boolean;
}

export const RallyeFirstVisitBanner: React.FC<RallyeFirstVisitBannerProps> = ({ visible }) => {
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState<boolean>(() => isRallyeBannerDismissed());

  if (!visible || dismissed) return null;

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    dismissRallyeBanner();
    setDismissed(true);
  };

  const handleOpen = () => {
    analytics.trackFeatureUse('rallye_open_from_map', { source: 'first_visit_banner' });
    navigate('/rallye');
  };

  return (
    <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-24px)] max-w-md px-1 pointer-events-auto">
      <div
        className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-[#FFFBF0] text-[#1A2138]"
        style={{
          border: '2px solid #1A2138',
          boxShadow: '3px 3px 0 #1A2138',
          fontFamily: "'Segoe UI', system-ui, sans-serif",
        }}
      >
        <button
          type="button"
          onClick={handleOpen}
          className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
        >
          <img
            src={resolveRallyePierrePath('accueil')}
            alt="Pierre, guide du rallye BD"
            className="w-11 h-11 rounded-xl object-cover object-top shrink-0 border-2 border-[#1A2138]"
          />
          <div className="min-w-0 flex-1">
            <div className="inline-block px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-[#FACC15] border border-[#1A2138] leading-none mb-0.5">
              En famille · Dès 6 ans
            </div>
            <div className="text-xs font-extrabold leading-tight truncate">
              À l'abordage de l'île Feydeau !
            </div>
            <div className="text-[11px] font-semibold text-[#0F766E] truncate">
              17 énigmes BD avec Pierre →
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Fermer la bannière du rallye"
          className="w-7 h-7 rounded-full bg-white text-[#1A2138] text-xs font-extrabold border-2 border-[#1A2138] flex items-center justify-center shrink-0 hover:bg-amber-50"
        >
          ✕
        </button>
      </div>
    </div>
  );
};

/**
 * Pastille flottante « ← Retour au rallye » affichée sur /map lorsqu'on arrive
 * depuis la carte « Au programme, tout près » d'une énigme du rallye.
 * Reste visible et cliquable même par-dessus la modale d'un artiste/événement.
 */
export const RallyeReturnFloatingPill: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const detour = getRallyeDetourReturn();
  const hasQueryFlag = new URLSearchParams(location.search).get('fromRallye') === '1';

  if (!detour && !hasQueryFlag) return null;

  const stepNum = detour ? detour.stepIndex + 1 : null;

  return (
    <button
      type="button"
      onClick={() => {
        analytics.trackFeatureUse('rallye_return_from_event', { stepNum });
        navigate('/rallye');
      }}
      className="fixed top-3 left-3 z-[120] flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full bg-[#FACC15] text-[#1A2138] text-xs font-extrabold transition-transform hover:scale-105 active:translate-y-0.5 pointer-events-auto"
      style={{
        border: '2px solid #1A2138',
        boxShadow: '2.5px 2.5px 0 #1A2138',
        fontFamily: "'Segoe UI', system-ui, sans-serif",
      }}
    >
      <img
        src={resolveRallyePierrePath('accueil')}
        alt=""
        className="w-6 h-6 rounded-full object-cover object-top border border-[#1A2138]"
      />
      <span>← Retour au rallye{stepNum ? ` (Étape ${stepNum})` : ''}</span>
    </button>
  );
};
