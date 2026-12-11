/**
 * Écran 1 : Accueil & Lettre de Pierre le mousse.
 * Inclut l'attribution officielle « Direction du Patrimoine et de l'Archéologie — Ville de Nantes ».
 */
import React from 'react';
import {
  RALLYE_TOTAL_QUESTIONS,
  resolveRallyeLogoPath,
  resolveRallyePierrePath,
} from '@/data/rallyeData';

interface RallyeWelcomeProps {
  hasStarted: boolean;
  solvedCount: number;
  onBackToMap: () => void;
  onStart: () => void;
  onResumePlan: () => void;
}

export const RallyeWelcome: React.FC<RallyeWelcomeProps> = ({
  hasStarted,
  solvedCount,
  onBackToMap,
  onStart,
  onResumePlan,
}) => {
  return (
    <div className="bd-paper h-full flex flex-col overflow-y-auto rallye-scroll">
      <div className="flex items-center px-4 pt-2.5 pb-1.5 shrink-0">
        <button
          type="button"
          onClick={onBackToMap}
          className="px-2.5 py-1 rounded-xl bg-white text-xs font-bold"
          style={{ border: '2px solid var(--ink)', boxShadow: '2px 2px 0 var(--ink)' }}
        >
          ← Carte
        </button>
      </div>

      <div className="px-4 shrink-0">
        <div
          className="rallye-welcome-hero relative overflow-hidden bd-card mx-auto w-full max-w-[310px] sm:max-w-[336px]"
          style={{ background: '#F6EEDF' }}
        >
          <img
            src={resolveRallyePierrePath('accueil')}
            alt="Pierre le mousse sur les quais de l'île Feydeau"
            className="w-full h-auto block"
          />
          <div
            className="absolute top-2.5 left-2.5 px-3 py-1 rounded-full text-xs font-extrabold"
            style={{ background: 'var(--gold)', border: '2px solid var(--ink)' }}
          >
            À l'abordage !
          </div>
        </div>
      </div>

      <div className="rallye-welcome-body px-4 pt-2.5 flex-1 flex flex-col gap-2">
        <div className="rallye-welcome-bubble bd-bubble p-3 space-y-1.5">
          <h1 className="text-base font-extrabold" style={{ color: 'var(--terra)' }}>
            Bonjour ! Moi c'est Pierre
          </h1>
          <p className="text-[14px] leading-relaxed font-medium">
            Un armateur veut bien m'embarquer comme mousse, à une condition :{' '}
            <strong>retrouver sa maison sur l'île Feydeau</strong> !
          </p>
          <p className="text-[14px] leading-relaxed font-bold" style={{ color: 'var(--loire-deep)' }}>
            À chaque étape, on récolte un indice dans mon carnet de bord. Prêt à jouer ?
          </p>
          <div
            className="pt-2 border-t-2 border-dashed text-xs leading-relaxed flex items-center gap-2"
            style={{ borderColor: 'rgba(26, 33, 56, 0.18)' }}
          >
            <svg viewBox="0 0 36 32" className="w-8 h-7 shrink-0" aria-hidden="true">
              <path d="M4 22 L32 22 L27 29 L9 29 Z" fill="#EA580C" stroke="#1A2138" strokeWidth={2} />
              <path d="M18 22 L18 4 L30 19 Z" fill="#FFFFFF" stroke="#1A2138" strokeWidth={2} />
              <path d="M16 22 L16 8 L7 19 Z" fill="#FACC15" stroke="#1A2138" strokeWidth={2} />
            </svg>
            <span>
              <strong>Armateur :</strong> personne qui équipe et fait naviguer un grand navire.
            </span>
          </div>
        </div>

        <div className="rallye-welcome-pills grid grid-cols-3 gap-2 text-center">
          <div
            className="py-2 px-1 rounded-2xl text-xs font-extrabold"
            style={{ background: 'var(--gold-soft)', border: '2px solid var(--ink)' }}
          >
            ⏱ Libre · 30–60m
          </div>
          <div
            className="py-2 px-1 rounded-2xl text-xs font-extrabold"
            style={{ background: 'var(--loire-tint)', border: '2px solid var(--ink)' }}
          >
            🔍 11 étapes
          </div>
          <div
            className="py-2 px-1 rounded-2xl text-xs font-extrabold"
            style={{ background: 'var(--terra-soft)', border: '2px solid var(--ink)' }}
          >
            ⚓ Dès 6 ans
          </div>
        </div>

        <div className="mt-auto pb-3 pt-1 space-y-2">
          {hasStarted ? (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={onResumePlan}
                className="rallye-welcome-cta bd-btn w-full py-3.5 text-white text-base font-extrabold"
                style={{ background: 'var(--terra)' }}
              >
                Reprendre l'aventure ({solvedCount}/{RALLYE_TOTAL_QUESTIONS}) →
              </button>
              <button
                type="button"
                onClick={onStart}
                className="w-full py-1 text-xs font-bold underline"
                style={{ color: 'var(--loire-deep)' }}
              >
                Modifier les réglages (duo, voix, GPS)
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onStart}
              className="rallye-welcome-cta bd-btn w-full py-3.5 text-white text-base font-extrabold"
              style={{ background: 'var(--terra)' }}
            >
              Embarquer avec Pierre →
            </button>
          )}
          <div className="text-center text-xs font-semibold opacity-80">
            Départ conseillé : place de la Petite Hollande
          </div>
          <div
            className="rallye-welcome-credit p-2.5 rounded-2xl bg-white flex items-center gap-2.5"
            style={{ border: '1.5px solid rgba(26, 33, 56, 0.25)' }}
          >
            <img
              src={resolveRallyeLogoPath()}
              alt="Nantes Patrimoine vivant"
              className="h-8 w-auto object-contain shrink-0"
            />
            <div className="text-[10.5px] leading-snug text-left">
              <div className="font-extrabold">Direction du Patrimoine et de l'Archéologie</div>
              <div className="opacity-75">
                Rallye original créé par la <strong>Ville de Nantes</strong>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
