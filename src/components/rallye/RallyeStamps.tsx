/**
 * Illustrations vectorielles Ligne Claire du Rallye :
 * - 11 tampons encre marine terracotta (zéro emoji système)
 * - 4 blasons héraldiques d'équipage
 * - 4 globes cartographiques nautiques (Énigme 13)
 * - Plaques de rue (Énigme 1) & barre de progression voilier nantais
 */
import React from 'react';
import { resolveRallyeBdPath, resolveRallyePhotoPath } from '@/data/rallyeData';
import type { ContinentKey, RallyeArt } from '@/types/rallye';

export const RallyeStampIcon: React.FC<{
  stepIndex: number;
  size?: number;
  color?: string;
}> = ({ stepIndex, size = 20, color = '#EA580C' }) => {
  const renderPath = () => {
    switch (stepIndex) {
      case 0: // Ancre
        return (
          <>
            <circle cx="12" cy="5.5" r="2" />
            <path d="M12 7.5V19.5M8.5 10.5H15.5M5.5 14.5C6.5 18 9 19.5 12 19.5C15 19.5 17.5 18 18.5 14.5" />
          </>
        );
      case 1: // Pirate (bicorne + sabres)
        return (
          <>
            <path d="M3.5 13.5C5 8 8.5 6.5 12 6.5C15.5 6.5 19 8 20.5 13.5L18 15H6Z" />
            <circle cx="12" cy="10.8" r="1.4" />
            <path d="M7 18L17 15.5M17 18L7 15.5" />
          </>
        );
      case 2: // Heurtoir (anneau de porte)
        return (
          <>
            <circle cx="12" cy="7" r="2.2" />
            <circle cx="12" cy="14" r="5" />
            <circle cx="12" cy="18.8" r="1.3" />
          </>
        );
      case 3: // Courage (écu héraldique)
        return (
          <>
            <path d="M5.5 5.5H18.5V12C18.5 16.5 15.5 19 12 20.5C8.5 19 5.5 16.5 5.5 12Z" />
            <path d="M12 8.5L13.2 11.2L16 11.5L13.8 13.3L14.5 16L12 14.5L9.5 16L10.2 13.3L8 11.5L10.8 11.2Z" />
          </>
        );
      case 4: // Loire (vagues + quai)
        return (
          <path d="M3 10.5Q6 8 9 10.5T15 10.5T21 10.5M3 15Q6 12.5 9 15T15 15T21 15M8 7L12 4L16 7" />
        );
      case 5: // Neptune (trident)
        return (
          <path d="M12 4V20M7 5.5V10C7 12 9 13 12 13C15 13 17 12 17 10V5.5M10 6L12 4L14 6" />
        );
      case 6: // Puits d'eau douce
        return (
          <>
            <path d="M5 9L12 4.5L19 9" />
            <path d="M7.5 9V14M16.5 9V14M12 7.5V12.5" />
            <rect x="6" y="14" width="12" height="6" rx="1.5" />
            <path d="M9.5 14V20M14.5 14V20" />
          </>
        );
      case 7: // Monde (mappemonde)
        return (
          <>
            <circle cx="12" cy="12" r="8" />
            <ellipse cx="12" cy="12" rx="3.8" ry="8" />
            <path d="M4.2 12H19.8M5.8 8H18.2M5.8 16H18.2" />
          </>
        );
      case 8: // Clé / Initiales
        return (
          <>
            <circle cx="8" cy="12" r="3.5" />
            <path d="M11.5 12H20M16.5 12V15.5M19.5 12V14.5" />
          </>
        );
      case 9: // Loupe (Œil de lynx)
        return (
          <>
            <circle cx="10.5" cy="10.5" r="5.5" />
            <path d="M14.8 14.8L19.5 19.5" />
            <circle cx="10.5" cy="10.5" r="2" />
          </>
        );
      case 10: // Temple du Goût (fronton grec)
      default:
        return (
          <>
            <path d="M4 9.5L12 4.5L20 9.5Z" />
            <path d="M6.5 9.5V17.5M10 9.5V17.5M14 9.5V17.5M17.5 9.5V17.5M4 18.5H20" />
          </>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke={color}
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="inline-block shrink-0"
      aria-hidden="true"
    >
      {renderPath()}
    </svg>
  );
};

export const CrewShieldIcon: React.FC<{ crewIdx: number; className?: string }> = ({
  crewIdx,
  className = 'w-6 h-6 inline-block shrink-0',
}) => {
  switch (crewIdx) {
    case 0: // Les Albatros
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <path d="M6 5H30V18C30 25.5 24 30 18 32.5C12 30 6 25.5 6 18Z" fill="#CCFBF1" stroke="#1A2138" strokeWidth={2} />
          <path d="M10 19C12.5 12 16 14 18 18C20 14 23.5 12 26 19" fill="none" stroke="#1A2138" strokeWidth={2.2} strokeLinecap="round" />
          <path d="M11 24Q18 21.5 25 24" fill="none" stroke="#0F766E" strokeWidth={1.8} strokeLinecap="round" />
        </svg>
      );
    case 1: // Les Corsaires
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <path d="M6 5H30V18C30 25.5 24 30 18 32.5C12 30 6 25.5 6 18Z" fill="#FFEDD5" stroke="#1A2138" strokeWidth={2} />
          <path d="M12 26V10L26 13.5L21.5 17L26 20.5L12 20.5" fill="#EA580C" stroke="#1A2138" strokeWidth={1.8} strokeLinejoin="round" />
        </svg>
      );
    case 2: // Les Capitaines
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <path d="M6 5H30V18C30 25.5 24 30 18 32.5C12 30 6 25.5 6 18Z" fill="#FEF9C3" stroke="#1A2138" strokeWidth={2} />
          <circle cx="18" cy="18" r="7" fill="none" stroke="#1A2138" strokeWidth={2} />
          <circle cx="18" cy="18" r="2.2" fill="#EA580C" stroke="#1A2138" strokeWidth={1.5} />
          <path d="M18 9V27M9 18H27M11.8 11.8L24.2 24.2M24.2 11.8L11.8 24.2" stroke="#1A2138" strokeWidth={1.6} strokeLinecap="round" />
        </svg>
      );
    case 3: // Les Mousses
    default:
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <path d="M6 5H30V18C30 25.5 24 30 18 32.5C12 30 6 25.5 6 18Z" fill="#E0F2FE" stroke="#1A2138" strokeWidth={2} />
          <circle cx="18" cy="11.5" r="2.2" fill="#FACC15" stroke="#1A2138" strokeWidth={1.6} />
          <path d="M18 14V25.5M14 17H22M12 21.5C13 25 15.5 26 18 26C20.5 26 23 25 24 21.5" fill="none" stroke="#1A2138" strokeWidth={2} strokeLinecap="round" />
        </svg>
      );
  }
};

export const ContinentGlobeIcon: React.FC<{ continentKey: ContinentKey }> = ({
  continentKey,
}) => {
  const clipId = `rallye-globe-${continentKey}`;
  return (
    <svg viewBox="0 0 96 84" className="w-full h-full block" aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <circle cx="48" cy="42" r="34" />
        </clipPath>
      </defs>
      <circle cx="48" cy="42" r="36" fill="#FFFDF8" stroke="#1A2138" strokeWidth={2.2} />
      <circle cx="48" cy="42" r="34" fill="#CCFBF1" stroke="#1A2138" strokeWidth={1.2} />
      <g clipPath={`url(#${clipId})`} opacity={0.28} stroke="#0F766E" strokeWidth={0.9} fill="none">
        <ellipse cx="48" cy="42" rx="16" ry="34" />
        <line x1="48" y1="8" x2="48" y2="76" />
        <line x1="14" y1="42" x2="82" y2="42" />
        <path d="M18 26 Q48 31 78 26 M18 58 Q48 53 78 58" />
      </g>
      <g clipPath={`url(#${clipId})`}>
        {continentKey === 'afrique' && (
          <>
            <path d="M35 20 L48 18 L57 22 L62 28 L66 36 L63 45 L58 55 L52 67 L46 66 L44 54 L41 44 L31 41 L28 33 L30 24 Z" fill="#FACC15" stroke="#1A2138" strokeWidth={1.9} strokeLinejoin="round" />
            <path d="M63 55 L66 52 L66 61 L63 62 Z" fill="#FACC15" stroke="#1A2138" strokeWidth={1.5} />
          </>
        )}
        {continentKey === 'asie' && (
          <>
            <path d="M24 25 L36 18 L56 17 L72 23 L74 30 L67 35 L68 44 L61 50 L57 44 L51 54 L47 45 L41 46 L36 39 L28 42 L24 35 Z" fill="#EA580C" stroke="#1A2138" strokeWidth={1.9} strokeLinejoin="round" />
            <path d="M72 36 L75 34 L74 42 L71 42 Z M59 56 L66 56 L67 60 L60 60 Z" fill="#EA580C" stroke="#1A2138" strokeWidth={1.4} />
          </>
        )}
        {continentKey === 'amsud' && (
          <path d="M38 15 L47 16 L56 23 L65 30 L64 38 L57 49 L50 61 L46 70 L42 66 L41 53 L37 41 L34 31 L35 21 Z" fill="#14B8A6" stroke="#1A2138" strokeWidth={1.9} strokeLinejoin="round" />
        )}
        {continentKey === 'europe' && (
          <>
            <path d="M23 52 L31 49 L35 42 L44 43 L48 53 L52 54 L48 45 L57 46 L63 53 L68 47 L72 34 L61 25 L54 27 L52 17 L44 16 L39 27 L45 31 L36 36 L26 39 L21 46 Z" fill="#38BDF8" stroke="#1A2138" strokeWidth={1.8} strokeLinejoin="round" />
            <path d="M26 27 L31 25 L32 34 L27 35 Z" fill="#38BDF8" stroke="#1A2138" strokeWidth={1.5} />
          </>
        )}
      </g>
      <g transform="translate(74, 14)" stroke="#1A2138" strokeWidth={1.2}>
        <path d="M0 -6 L1.5 -1.5 L6 0 L1.5 1.5 L0 6 L-1.5 1.5 L-6 0 L-1.5 -1.5 Z" fill="#EA580C" />
      </g>
    </svg>
  );
};

export const PlaqueArtIcon: React.FC<{ txt: string }> = ({ txt }) => (
  <svg viewBox="0 0 120 76" className="w-full h-full block" aria-hidden="true">
    <rect x="4" y="4" width="112" height="68" rx="12" fill="#1A2138" stroke="#1A2138" strokeWidth={2} />
    <rect x="10" y="10" width="100" height="56" rx="8" fill="none" stroke="#FACC15" strokeWidth={2.5} />
    <circle cx="17" cy="17" r="2.4" fill="#FACC15" />
    <circle cx="103" cy="17" r="2.4" fill="#FACC15" />
    <circle cx="17" cy="59" r="2.4" fill="#FACC15" />
    <circle cx="103" cy="59" r="2.4" fill="#FACC15" />
    <text x="60" y="48" textAnchor="middle" fontSize="30" fontWeight="900" fill="#FFFBF0">
      {txt}
    </text>
  </svg>
);

export const RallyeArtView: React.FC<{ art: RallyeArt; alt: string }> = ({ art, alt }) => {
  if (art.type === 'bd') {
    return (
      <img
        src={resolveRallyeBdPath(art.src)}
        alt={alt}
        className="w-full h-full object-cover rounded-xl block"
      />
    );
  }
  if (art.type === 'photo') {
    return (
      <img
        src={resolveRallyePhotoPath(art.src)}
        alt={alt}
        className="w-full h-full object-cover rounded-xl block"
      />
    );
  }
  if (art.type === 'plaque') {
    return <PlaqueArtIcon txt={art.txt} />;
  }
  return <ContinentGlobeIcon continentKey={art.key} />;
};

export const SailboatProgressBar: React.FC<{ pct: number }> = ({ pct }) => {
  const clamped = Math.max(6, Math.min(90, pct));
  return (
    <div
      className="relative h-7 rounded-full overflow-hidden flex items-center px-2"
      style={{ background: '#5EEAD4', border: '2px solid var(--ink)' }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-label="Progression dans le rallye"
    >
      <div
        className="absolute inset-y-0 left-0 transition-all duration-500"
        style={{ width: `${clamped + 4}%`, background: '#FACC15' }}
      />
      <svg
        className="absolute inset-0 w-full h-full opacity-30 pointer-events-none"
        preserveAspectRatio="none"
        viewBox="0 0 200 24"
        aria-hidden="true"
      >
        <path
          d="M0 16 Q10 11 20 16 T40 16 T60 16 T80 16 T100 16 T120 16 T140 16 T160 16 T180 16 T200 16"
          fill="none"
          stroke="#0F766E"
          strokeWidth={2}
        />
      </svg>
      <div
        className="absolute top-0 -translate-x-1/2 transition-all duration-500"
        style={{ left: `${clamped}%` }}
      >
        <svg viewBox="0 0 36 26" className="w-8 h-6 drop-shadow-sm" aria-hidden="true">
          <path d="M5 18 Q18 21 31 17 L27 23 Q18 24.5 9 23 Z" fill="#9A3412" stroke="#1A2138" strokeWidth={1.6} strokeLinejoin="round" />
          <line x1="29" y1="17.5" x2="34.5" y2="14" stroke="#1A2138" strokeWidth={1.6} strokeLinecap="round" />
          <path d="M16 18 L16 4" stroke="#1A2138" strokeWidth={1.6} />
          <path d="M16 5 Q25 9 24 16.5 L16 17 Z" fill="#FFFDF8" stroke="#1A2138" strokeWidth={1.5} strokeLinejoin="round" />
          <path d="M14.5 7 Q8 11 8.5 17 L14.5 17.5 Z" fill="#FEF9C3" stroke="#1A2138" strokeWidth={1.5} strokeLinejoin="round" />
          <path d="M16 4 L21 5.2 L16 6.8 Z" fill="#EA580C" stroke="#1A2138" strokeWidth={1.1} />
        </svg>
      </div>
      <span className="ml-auto relative z-10 flex items-center" title="Temple du Goût">
        <RallyeStampIcon stepIndex={10} size={16} color="#1A2138" />
      </span>
    </div>
  );
};
