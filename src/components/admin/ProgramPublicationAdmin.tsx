/**
 * Panneau admin de gestion du cycle de vie de publication du programme :
 * - off      : pause après les Journées du Patrimoine (masque l'édition passée)
 * - building : en construction dès jan/fév (affiche les inscriptions au fil de l'eau)
 * - live     : édition complète en ligne pour le week-end du festival
 */
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useData } from '@/hooks/useData';
import { apiFetch } from '@/lib/apiClient';
import { getAdminToken } from '@/services/adminAuth';
import type {
  ProgramPublicationMode,
  ProgramPublicationState,
} from '@/services/remoteContentService';
import { getPatrimoineWeekend } from '@/utils/patrimoineDates';

const MODE_OPTIONS: ReadonlyArray<{
  mode: ProgramPublicationMode;
  icon: string;
  label: string;
  desc: string;
}> = [
  {
    mode: 'off',
    icon: '⏸️',
    label: 'En pause (OFF)',
    desc: "Après les JEP : masque les expos de l'édition passée ; laisse le Rallye BD et l'histoire visibles.",
  },
  {
    mode: 'building',
    icon: '🛠️',
    label: 'En construction',
    desc: 'Dès janvier/février : affiche les nouveaux artistes au fil des inscriptions avec un bandeau dédié.',
  },
  {
    mode: 'live',
    icon: '🎉',
    label: 'En ligne (Festival)',
    desc: 'Programme complet publié pour les Journées du Patrimoine.',
  },
];

export function ProgramPublicationAdmin() {
  const { publication, refreshProgram } = useData();
  const defaultYear =
    new Date().getMonth() > 8 ? new Date().getFullYear() + 1 : new Date().getFullYear();

  const [mode, setMode] = useState<ProgramPublicationMode>(publication?.mode ?? 'live');
  const [editionYear, setEditionYear] = useState<number>(publication?.editionYear ?? defaultYear);
  const [message, setMessage] = useState<string>(publication?.message ?? '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!publication) return;
    setMode(publication.mode);
    setEditionYear(publication.editionYear);
    setMessage(publication.message ?? '');
  }, [publication]);

  const weekend = getPatrimoineWeekend(editionYear);

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiFetch('/api/program', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAdminToken()}`,
        },
        body: JSON.stringify({
          mode,
          editionYear,
          message: message.trim(),
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('Endpoint /api/program indisponible en local Vite pur (fonctionne sur Vercel).');
      }
      const data = (await res.json()) as { ok?: boolean; error?: string; publication?: ProgramPublicationState };
      if (!res.ok) {
        throw new Error(data.error || `Erreur HTTP ${res.status}`);
      }

      await refreshProgram();
      setFeedback({
        type: 'ok',
        text: `Statut enregistré (${mode.toUpperCase()} · édition ${editionYear}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur lors de la sauvegarde',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="border-2 border-amber-300">
      <CardHeader className="pb-3">
        <CardTitle className="text-[#4a5d94] text-lg">
          📅 Publication du programme (cycle de vie)
        </CardTitle>
        <p className="text-xs text-gray-600">
          Prochaines Journées du Patrimoine ({editionYear}) :{' '}
          <strong>
            {weekend.saturdayDay} &amp; {weekend.sundayDay} septembre {editionYear}
          </strong>
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {MODE_OPTIONS.map((opt) => {
            const active = mode === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                aria-pressed={active}
                onClick={() => setMode(opt.mode)}
                className={`p-3 rounded-lg border-2 text-left transition-colors ${
                  active
                    ? 'border-[#4a5d94] bg-blue-50'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <div className="font-bold text-sm text-[#1a2138]">
                  {opt.icon} {opt.label}
                </div>
                <p className="text-xs text-gray-600 mt-1 leading-snug">{opt.desc}</p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <Label htmlFor="edition-year">Année d'édition</Label>
            <Input
              id="edition-year"
              type="number"
              min={2025}
              max={2050}
              value={editionYear}
              onChange={(e) => setEditionYear(Number(e.target.value) || defaultYear)}
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="publication-msg">Message personnalisé (optionnel)</Label>
            <Input
              id="publication-msg"
              type="text"
              maxLength={240}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Ex : Les inscriptions artistes ouvrent bientôt !"
            />
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`p-2.5 rounded-lg text-xs font-medium ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-amber-50 text-amber-900 border border-amber-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <Button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="w-full bg-[#4a5d94] hover:bg-[#3a4b7a]"
        >
          {saving ? 'Enregistrement…' : 'Enregistrer le statut de publication'}
        </Button>
      </CardContent>
    </Card>
  );
}
