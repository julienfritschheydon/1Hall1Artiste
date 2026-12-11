/**
 * Écran 2 : Réglages rapides avant d'embarquer (Duo, Voix de Pierre, Guidage GPS).
 */
import React from 'react';
import {
  RALLYE_DIPLOMA_THRESHOLD,
  resolveRallyeBdPath,
  resolveRallyePierrePath,
} from '@/data/rallyeData';
import type { RallyeSettings } from '@/types/rallye';

interface RallyeSettingsProps {
  settings: RallyeSettings;
  onToggle: (key: keyof RallyeSettings) => void;
  onBack: () => void;
  onContinue: () => void;
}

const SETTING_ITEMS: Array<{
  key: keyof RallyeSettings;
  bdKey: string;
  title: string;
  desc: string;
}> = [
  {
    key: 'duo',
    bdKey: 'bd_set_duo',
    title: 'Jouer à deux, tour à tour',
    desc: "L'adulte et l'enfant se passent la lecture et les réponses.",
  },
  {
    key: 'voice',
    bdKey: 'bd_set_voice',
    title: 'Voix de Pierre (audio)',
    desc: 'Pierre lit chaque énigme à voix haute pour les 6–7 ans.',
  },
  {
    key: 'gps',
    bdKey: 'bd_set_gps',
    title: 'Guidage GPS',
    desc: 'Pierre indique la distance et la direction de chaque étape.',
  },
];

export const RallyeSettingsScreen: React.FC<RallyeSettingsProps> = ({
  settings,
  onToggle,
  onBack,
  onContinue,
}) => {
  return (
    <div className="bd-paper h-full flex flex-col p-4 overflow-y-auto rallye-scroll space-y-3.5">
      <button
        type="button"
        onClick={onBack}
        className="self-start px-2.5 py-1 rounded-xl bg-white text-xs font-bold"
        style={{ border: '2px solid var(--ink)', boxShadow: '2px 2px 0 var(--ink)' }}
      >
        ← Retour
      </button>

      <div className="flex items-center gap-3">
        <img
          src={resolveRallyePierrePath('indice')}
          alt="Pierre ajuste les réglages"
          className="w-16 h-16 rounded-2xl object-cover shrink-0"
          style={{ border: '2px solid var(--ink)', boxShadow: '2.5px 2.5px 0 var(--gold)' }}
        />
        <div>
          <h2 className="text-xl font-extrabold leading-tight">Avant d'embarquer</h2>
          <p className="text-sm font-bold mt-0.5" style={{ color: 'var(--terra)' }}>
            Règle le jeu comme tu veux !
          </p>
        </div>
      </div>

      <div className="space-y-2.5 pt-1">
        {SETTING_ITEMS.map((item) => {
          const on = settings[item.key];
          return (
            <div key={item.key} className="bd-card p-3 flex items-center gap-3">
              <span
                className="rounded-2xl overflow-hidden flex items-center justify-center shrink-0"
                style={{
                  width: 52,
                  height: 52,
                  background: on ? 'var(--loire-soft)' : '#F1F5F9',
                  border: '2px solid var(--ink)',
                }}
              >
                <img
                  src={resolveRallyeBdPath(item.bdKey)}
                  alt=""
                  className="w-full h-full object-cover rounded-xl block transition-all"
                  style={{
                    opacity: on ? 1 : 0.55,
                    filter: on ? 'none' : 'grayscale(0.7)',
                  }}
                />
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-extrabold leading-snug">{item.title}</div>
                <div className="text-xs leading-snug opacity-80 mt-0.5">{item.desc}</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={item.title}
                onClick={() => onToggle(item.key)}
                className="h-7 rounded-full p-0.5 relative shrink-0 transition-colors"
                style={{
                  width: 52,
                  border: '2px solid var(--ink)',
                  background: on ? 'var(--loire)' : '#E2E8F0',
                }}
              >
                <span
                  className="block w-5 h-5 rounded-full bg-white transition-transform"
                  style={{
                    border: '1.5px solid var(--ink)',
                    transform: `translateX(${on ? '24px' : '0px'})`,
                  }}
                />
              </button>
            </div>
          );
        })}
      </div>

      <div
        className="p-3 rounded-2xl text-xs leading-relaxed font-medium"
        style={{ background: 'var(--gold-soft)', border: '2px dashed var(--ink)' }}
      >
        <strong>Parcours libre :</strong> tu peux faire les étapes dans l'ordre que tu veux, en
        passer une, et débloquer ton diplôme dès {RALLYE_DIPLOMA_THRESHOLD} énigmes réussies !
      </div>

      <div className="mt-auto pt-2 pb-1 space-y-2">
        <button
          type="button"
          onClick={onContinue}
          className="bd-btn w-full py-3.5 text-white text-base font-extrabold"
          style={{ background: 'var(--terra)' }}
        >
          C'est parti ! →
        </button>
        <div className="text-center text-[10.5px] font-semibold opacity-70">
          Contenu original : Direction du Patrimoine et de l'Archéologie · Ville de Nantes
        </div>
      </div>
    </div>
  );
};
