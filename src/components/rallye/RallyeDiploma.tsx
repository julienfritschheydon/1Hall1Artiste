/**
 * Écran 6 : Diplôme 100 % positif + export PNG haute résolution (900x1200).
 */
import React, { useState } from 'react';
import {
  getRallyeRank,
  RALLYE_CREWS,
  RALLYE_DIPLOMA_THRESHOLD,
  RALLYE_STEPS,
  resolveRallyeLogoPath,
  resolveRallyePierrePath,
} from '@/data/rallyeData';
import { CrewShieldIcon, RallyeStampIcon } from '@/components/rallye/RallyeStamps';
import { analytics } from '@/services/firebaseAnalytics';
import { trackRallyeStat } from '@/services/rallyeStatsService';
import { exportDiplomaPng, shareDiplomaPng } from '@/utils/rallyeDiplomaCanvas';

interface RallyeDiplomaProps {
  solvedCount: number;
  crewIdx: number;
  customCrewName: string;
  activeCrewName: string;
  onSelectCrew: (idx: number) => void;
  onChangeCustomCrewName: (name: string) => void;
  onBack: () => void;
  onReset: () => void;
}

export const RallyeDiploma: React.FC<RallyeDiplomaProps> = ({
  solvedCount,
  crewIdx,
  customCrewName,
  activeCrewName,
  onSelectCrew,
  onChangeCustomCrewName,
  onBack,
  onReset,
}) => {
  const [exportMsg, setExportMsg] = useState('');
  const [exporting, setExporting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [previewPng, setPreviewPng] = useState<{ dataUrl: string; fileName: string } | null>(null);

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const today = new Date().toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const displayedCount = Math.max(RALLYE_DIPLOMA_THRESHOLD, solvedCount);
  const rank = getRallyeRank(displayedCount);

  const handleDownload = async () => {
    setExporting(true);
    setExportMsg('');
    const result = await exportDiplomaPng({
      crewName: activeCrewName,
      solvedCount: displayedCount,
    });
    setExporting(false);
    setExportMsg(result.message);
    if (result.ok) {
      if (result.dataUrl && result.fileName) {
        setPreviewPng({ dataUrl: result.dataUrl, fileName: result.fileName });
      }
      analytics.trackFeatureUse('rallye_diploma_downloaded', {
        method: result.method,
        solvedCount: displayedCount,
      });
      trackRallyeStat({
        event: 'diploma_downloaded',
        rank,
      });
    }
  };

  const handleShare = async () => {
    if (!previewPng) return;
    const res = await shareDiplomaPng(previewPng.dataUrl, activeCrewName, previewPng.fileName);
    setExportMsg(res.message);
  };

  return (
    <div className="rallye-diploma-root bd-paper h-full flex flex-col p-4 overflow-y-auto rallye-scroll gap-3">
      <div className="flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="px-2.5 py-1 rounded-xl bg-white text-xs font-bold"
          style={{ border: '2px solid var(--ink)' }}
        >
          ← Retour
        </button>
        <span
          className="px-2.5 py-0.5 rounded-full text-xs font-bold"
          style={{ background: 'var(--gold)', border: '2px solid var(--ink)' }}
        >
          100 % positif · Export PNG
        </span>
      </div>

      {/* Aperçu fidèle du Diplôme */}
      <div className="bd-card overflow-hidden shrink-0">
        <div className="relative">
          <img
            src={resolveRallyePierrePath('diplome')}
            alt="Diplôme officiel du rallye de l'île Feydeau"
            className="rallye-diploma-hero w-full h-36 object-cover object-top block"
          />
          <span
            className="absolute bottom-2 left-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold"
            style={{ background: 'var(--gold)', border: '2px solid var(--ink)' }}
          >
            Rallye de l'île Feydeau
          </span>
        </div>

        <div className="rallye-diploma-card-body p-3.5 text-center flex flex-col items-center gap-2">
          <div className="text-xs font-bold" style={{ color: 'var(--loire-deep)' }}>
            Diplôme officiel de
          </div>
          <div className="rallye-diploma-rank text-2xl font-extrabold leading-tight">{rank}</div>
          <div className="text-xs font-medium opacity-75">décerné avec fierté à l'équipage</div>
          <div
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-2xl text-lg font-extrabold max-w-full"
            style={{
              background: 'var(--gold)',
              color: 'var(--terra)',
              border: '2px solid var(--ink)',
            }}
          >
            <CrewShieldIcon crewIdx={crewIdx} />
            <span className="truncate">{activeCrewName}</span>
          </div>
          <div className="text-xs font-bold" style={{ color: 'var(--loire-deep)' }}>
            ✨ {displayedCount} énigmes explorées · Maison de Guillaume Grou trouvée !
          </div>
          <div className="flex flex-wrap justify-center gap-1 pt-0.5">
            {RALLYE_STEPS.map((step, i) => (
              <span
                key={step.index}
                title={step.stampName}
                className="w-6 h-6 rounded-full flex items-center justify-center"
                style={{ border: '1.5px solid var(--terra)', background: '#FFF7ED' }}
              >
                <RallyeStampIcon stepIndex={i} size={13} color="#EA580C" />
              </span>
            ))}
          </div>
          <div
            className="flex justify-between items-center pt-2 border-t border-dashed text-xs font-semibold opacity-75"
            style={{ borderColor: 'rgba(26, 33, 56, 0.2)' }}
          >
            <span>{today}</span>
            <span className="font-extrabold" style={{ color: 'var(--terra)' }}>
              Signé : Pierre
            </span>
          </div>
          <div
            className="pt-1.5 border-t flex items-center justify-center gap-2"
            style={{ borderColor: 'rgba(26, 33, 56, 0.12)' }}
          >
            <img
              src={resolveRallyeLogoPath()}
              alt="Nantes Patrimoine vivant"
              className="h-5 w-auto object-contain shrink-0"
            />
            <span className="text-[9.5px] font-bold text-left leading-tight opacity-80">
              Direction du Patrimoine et de l'Archéologie · Ville de Nantes
            </span>
          </div>
        </div>
      </div>

      {/* Sélecteur d'écusson + nom personnalisé optionnel */}
      <div className="space-y-1.5">
        <div className="text-xs font-extrabold">Choisis ton écusson d'équipage :</div>
        <div className="grid grid-cols-2 gap-2">
          {RALLYE_CREWS.map((crew) => {
            const active = crewIdx === crew.idx;
            return (
              <button
                key={crew.idx}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  onSelectCrew(crew.idx);
                  setExportMsg('');
                }}
                className="rallye-diploma-crew-btn bd-btn px-2.5 py-2 flex items-center gap-2 text-xs font-extrabold"
                style={{
                  background: active ? 'var(--ink)' : '#FFFFFF',
                  color: active ? 'var(--gold)' : 'var(--ink)',
                }}
              >
                <CrewShieldIcon crewIdx={crew.idx} />
                <span className="truncate">{crew.name}</span>
              </button>
            );
          })}
        </div>

        <label className="block pt-1">
          <span className="sr-only">Nom personnalisé de l'équipage (optionnel)</span>
          <input
            type="text"
            maxLength={24}
            value={customCrewName}
            onChange={(e) => {
              onChangeCustomCrewName(e.target.value);
              setExportMsg('');
            }}
            placeholder="Ou écris le prénom des mousses (optionnel)…"
            className="rallye-diploma-input w-full px-3 py-2 rounded-xl bg-white text-xs font-bold"
            style={{ border: '2px solid var(--ink)' }}
          />
        </label>
      </div>

      <button
        type="button"
        onClick={handleDownload}
        disabled={exporting}
        className="rallye-diploma-dl bd-btn w-full py-3 text-white text-sm font-extrabold disabled:opacity-60"
        style={{ background: 'var(--terra)' }}
      >
        {exporting ? 'Génération du diplôme…' : '📥 Télécharger mon diplôme (image PNG)'}
      </button>

      {exportMsg && (
        <div
          role="status"
          className="text-center text-xs font-bold"
          style={{ color: 'var(--loire-deep)' }}
        >
          {exportMsg}
        </div>
      )}

      {/* Réinitialisation douce (confirmation en 2 temps) */}
      <div className="pt-1 text-center">
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="text-xs font-bold opacity-65 hover:opacity-100 underline"
          >
            ↺ Recommencer une nouvelle partie
          </button>
        ) : (
          <div className="inline-flex items-center gap-2 p-2 rounded-xl bg-white" style={{ border: '1.5px solid var(--ink)' }}>
            <span className="text-[11px] font-bold">Effacer la progression ?</span>
            <button
              type="button"
              onClick={() => {
                setConfirmReset(false);
                onReset();
              }}
              className="px-2 py-0.5 rounded-lg text-[11px] font-extrabold text-white"
              style={{ background: 'var(--terra)' }}
            >
              Oui
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-slate-100"
            >
              Annuler
            </button>
          </div>
        )}
      </div>
      {/* Modale d'aperçu direct du PNG généré (permet de voir & enregistrer sur mobile) */}
      {previewPng && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Aperçu du diplôme PNG"
          className="fixed inset-0 z-50 flex items-center justify-center p-3"
          style={{ background: 'rgba(15, 23, 42, 0.92)' }}
        >
          <div className="w-full max-w-md max-h-[92dvh] flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-white">
              <span className="text-xs font-extrabold">
                Diplôme PNG prêt · Appui long pour enregistrer dans Photos
              </span>
              <button
                type="button"
                onClick={() => setPreviewPng(null)}
                aria-label="Fermer l'aperçu du diplôme"
                className="w-8 h-8 rounded-full bg-white text-[#1A2138] font-extrabold text-sm shrink-0 flex items-center justify-center"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden rounded-2xl">
              <img
                src={previewPng.dataUrl}
                alt={`Diplôme PNG de l'équipage ${activeCrewName}`}
                className="max-h-[72dvh] w-auto object-contain rounded-2xl block"
                style={{ border: '2px solid #FFFFFF' }}
              />
            </div>
            <div className="flex items-center gap-2">
              <a
                href={previewPng.dataUrl}
                download={previewPng.fileName}
                className="bd-btn flex-1 py-2.5 text-center text-xs font-extrabold text-white"
                style={{ background: 'var(--terra)' }}
              >
                📥 Enregistrer le PNG
              </a>
              {canNativeShare && (
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="bd-btn px-3.5 py-2.5 text-xs font-extrabold"
                  style={{ background: 'var(--gold)', color: 'var(--ink)' }}
                >
                  📤 Partager
                </button>
              )}
              <button
                type="button"
                onClick={() => setPreviewPng(null)}
                className="bd-btn px-3.5 py-2.5 bg-white text-xs font-extrabold"
                style={{ color: 'var(--ink)' }}
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
