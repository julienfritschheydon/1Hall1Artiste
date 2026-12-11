/**
 * Tableau de bord administrateur des statistiques anonymes du Rallye BD.
 * Lit les compteurs agrégés dans Firebase RTDB via /api/community?scope=rallye-stats.
 */
import { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RALLYE_QUESTIONS, RALLYE_STEPS } from '@/data/rallyeData';
import {
  buildRallyeStatsCsv,
  fetchRallyeStats,
  type RallyeStatsReport,
} from '@/services/rallyeStatsService';

type RangeKey = '1' | '7' | '30' | 'all';

const RANGE_OPTIONS: ReadonlyArray<{ key: RangeKey; label: string }> = [
  { key: '1', label: "Aujourd'hui" },
  { key: '7', label: '7 jours' },
  { key: '30', label: '30 jours' },
  { key: 'all', label: 'Tout' },
];

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 100);
}

export function RallyeStatsAdmin() {
  const [range, setRange] = useState<RangeKey>('30');
  const [report, setReport] = useState<RallyeStatsReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(async (selectedRange: RangeKey) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchRallyeStats(selectedRange);
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement des statistiques');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStats(range);
  }, [range, loadStats]);

  const handleExportCsv = () => {
    if (!report) return;
    const csv = buildRallyeStatsCsv(report);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `stats-rallye-feydeau-${report.range}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const maxQuestionTotal = report
    ? Math.max(1, ...report.questions.map((q) => q.solved + q.helped + q.skipped))
    : 1;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-[#4a5d94]">
                🧭 Statistiques du Rallye BD (Île Feydeau)
              </CardTitle>
              <p className="text-xs text-gray-500 mt-1">
                Compteurs 100 % anonymes (RTDB, zéro donnée personnelle).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {RANGE_OPTIONS.map((opt) => (
                <Button
                  key={opt.key}
                  size="sm"
                  variant={range === opt.key ? 'default' : 'outline'}
                  className={range === opt.key ? 'bg-[#4a5d94]' : ''}
                  onClick={() => setRange(opt.key)}
                  disabled={loading}
                >
                  {opt.label}
                </Button>
              ))}
              <Button
                size="sm"
                variant="outline"
                onClick={() => void loadStats(range)}
                disabled={loading}
                aria-label="Actualiser les statistiques"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleExportCsv}
                disabled={!report}
              >
                <Download className="h-4 w-4 mr-1" />
                CSV
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-sm">
              {error}
            </div>
          )}

          {loading && !report && (
            <div className="text-sm text-gray-500 py-6 text-center">
              Chargement des statistiques du rallye…
            </div>
          )}

          {report && (
            <>
              {/* 4 KPIs principaux */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg border bg-slate-50">
                  <div className="text-xs text-gray-500 font-medium">Parties démarrées</div>
                  <div className="text-2xl font-bold text-[#1a2138] mt-1">
                    {report.totals.started}
                  </div>
                </div>
                <div className="p-3 rounded-lg border bg-emerald-50">
                  <div className="text-xs text-emerald-800 font-medium">Parties terminées</div>
                  <div className="text-2xl font-bold text-emerald-900 mt-1">
                    {report.totals.completed}
                    <span className="text-sm font-semibold ml-1.5 opacity-80">
                      ({pct(report.totals.completed, report.totals.started)} %)
                    </span>
                  </div>
                </div>
                <div className="p-3 rounded-lg border bg-amber-50">
                  <div className="text-xs text-amber-800 font-medium">Diplômes téléchargés</div>
                  <div className="text-2xl font-bold text-amber-900 mt-1">
                    {report.totals.diplomaDownloaded}
                  </div>
                </div>
                <div className="p-3 rounded-lg border bg-blue-50">
                  <div className="text-xs text-blue-800 font-medium">Détours festival</div>
                  <div className="text-2xl font-bold text-blue-900 mt-1">
                    {report.totals.detourArtist}
                  </div>
                  <div className="text-[11px] text-blue-700">Clics artistes / événements</div>
                </div>
              </div>

              {/* Préférences & Grades */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded-lg border space-y-2">
                  <h3 className="text-sm font-semibold text-[#1a2138]">
                    Réglages choisis au départ
                  </h3>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="p-2 rounded bg-slate-50">
                      <div className="font-bold text-base">
                        {pct(report.totals.settingsDuo, report.totals.started)} %
                      </div>
                      <div className="text-gray-600">🤝 Mode Duo</div>
                    </div>
                    <div className="p-2 rounded bg-slate-50">
                      <div className="font-bold text-base">
                        {pct(report.totals.settingsVoice, report.totals.started)} %
                      </div>
                      <div className="text-gray-600">🔊 Voix Pierre</div>
                    </div>
                    <div className="p-2 rounded bg-slate-50">
                      <div className="font-bold text-base">
                        {pct(report.totals.settingsGps, report.totals.started)} %
                      </div>
                      <div className="text-gray-600">🧭 GPS actif</div>
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-lg border space-y-2">
                  <h3 className="text-sm font-semibold text-[#1a2138]">
                    Grades sur les diplômes téléchargés
                  </h3>
                  <div className="space-y-1 text-xs">
                    {Object.entries(report.ranks).map(([rankName, count]) => (
                      <div key={rankName} className="flex items-center justify-between">
                        <span className="font-medium text-gray-700">{rankName}</span>
                        <span className="font-bold text-[#1a2138]">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Entonnoir des 17 énigmes */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#1a2138]">
                    Entonnoir par énigme (1 → 17)
                  </h3>
                  <div className="flex items-center gap-3 text-[11px] text-gray-600">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-sm bg-teal-600 inline-block" /> Réussie
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" /> Aidée
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-sm bg-rose-400 inline-block" /> Passée
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {report.questions.map((row) => {
                    const qMeta = RALLYE_QUESTIONS[row.id - 1];
                    const stepMeta = qMeta ? RALLYE_STEPS[qMeta.stepIndex] : null;
                    const total = row.solved + row.helped + row.skipped;
                    const frictionPct = pct(row.helped + row.skipped, total);
                    const isHard = total >= 5 && frictionPct >= 40;

                    return (
                      <div
                        key={row.id}
                        className="grid grid-cols-12 items-center gap-2 text-xs py-1 border-b border-gray-100 last:border-b-0"
                      >
                        <div className="col-span-5 sm:col-span-4 truncate">
                          <span className="font-bold text-[#1a2138]">Q{row.id}</span>
                          {stepMeta && (
                            <span className="text-gray-500 ml-1">· {stepMeta.stampName}</span>
                          )}
                          {isHard && (
                            <span
                              title="Taux d'aide ou passage >= 40 %"
                              className="ml-1 text-amber-600 font-bold"
                            >
                              ⚠️
                            </span>
                          )}
                        </div>
                        <div className="col-span-4 sm:col-span-5">
                          <div className="w-full h-3 rounded-full bg-gray-100 overflow-hidden flex">
                            <div
                              className="bg-teal-600 h-full"
                              style={{ width: `${(row.solved / maxQuestionTotal) * 100}%` }}
                            />
                            <div
                              className="bg-amber-400 h-full"
                              style={{ width: `${(row.helped / maxQuestionTotal) * 100}%` }}
                            />
                            <div
                              className="bg-rose-400 h-full"
                              style={{ width: `${(row.skipped / maxQuestionTotal) * 100}%` }}
                            />
                          </div>
                        </div>
                        <div className="col-span-3 text-right tabular-nums text-[11px] text-gray-700">
                          <span className="text-teal-700 font-semibold">{row.solved}</span>
                          {' / '}
                          <span className="text-amber-700">{row.helped}</span>
                          {' / '}
                          <span className="text-rose-600">{row.skipped}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Historique journalier */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[#1a2138]">Activité par jour</h3>
                {report.daily.length === 0 ? (
                  <p className="text-xs text-gray-500">
                    Aucune partie enregistrée sur cette période pour le moment.
                  </p>
                ) : (
                  <div className="overflow-x-auto border rounded-lg">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-gray-600 border-b">
                        <tr>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3 text-right">Démarrées</th>
                          <th className="py-2 px-3 text-right">Terminées</th>
                          <th className="py-2 px-3 text-right">Diplômes</th>
                          <th className="py-2 px-3 text-right">Détours festival</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.daily.map((d) => (
                          <tr key={d.date} className="border-b last:border-b-0">
                            <td className="py-1.5 px-3 font-medium">{d.date}</td>
                            <td className="py-1.5 px-3 text-right tabular-nums">{d.started}</td>
                            <td className="py-1.5 px-3 text-right tabular-nums">{d.completed}</td>
                            <td className="py-1.5 px-3 text-right tabular-nums">
                              {d.diplomaDownloaded}
                            </td>
                            <td className="py-1.5 px-3 text-right tabular-nums">
                              {d.detourArtist}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
