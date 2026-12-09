'use client';

import { useEffect, useState, useCallback } from 'react';
import { BarChart3, CalendarPlus, Check, Clock, Flame, Link2, ListChecks, MapPin } from 'lucide-react';
import {
  API_URL,
  AnalyticsResponse,
  SessaoCorrida,
  ZonasResponse,
  fetchAnalytics,
  fetchSessoes,
  fetchZonasAtuais,
} from '../lib/api';
import { ZonasStrip } from '../components/ZonasStrip';
import { GeradorModal } from '../components/GeradorModal';
import { CheckinModal } from '../components/CheckinModal';
import { AnalyticsTab } from '../components/AnalyticsTab';

export default function HomePage() {
  const [abaAtiva, setAbaAtiva] = useState<'TREINOS' | 'ANALYTICS'>('TREINOS');
  const [zonas, setZonas] = useState<ZonasResponse>({});
  const [sessoes, setSessoes] = useState<SessaoCorrida[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [geradorAberto, setGeradorAberto] = useState(false);
  const [sessaoCheckin, setSessaoCheckin] = useState<SessaoCorrida | null>(null);

  const carregarDados = useCallback(async () => {
    const [zData, sData, aData] = await Promise.all([
      fetchZonasAtuais(),
      fetchSessoes(),
      fetchAnalytics(),
    ]);
    setZonas(zData);
    setSessoes(sData);
    setAnalytics(aData);
  }, []);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 pb-24">
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur px-4 pt-3 pb-2">
        <div className="mx-auto max-w-lg">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-white">
                Run<span className="text-emerald-400">Flow</span>
              </h1>
              <p className="text-[11px] text-zinc-400">Planilha Inteligente & Histórico</p>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={`${API_URL}/auth/strava`}
                className="flex items-center gap-1 rounded-xl border border-orange-500/30 bg-orange-500/10 px-3 py-1.5 text-xs font-semibold text-orange-400 hover:bg-orange-500/20"
              >
                <Link2 className="h-3.5 w-3.5" /> Strava
              </a>
              <button
                onClick={() => setGeradorAberto(true)}
                className="flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
              >
                <CalendarPlus className="h-3.5 w-3.5" /> Gerar Semana
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 rounded-xl bg-zinc-900 p-1 border border-zinc-800">
            <button
              onClick={() => setAbaAtiva('TREINOS')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                abaAtiva === 'TREINOS'
                  ? 'bg-zinc-800 text-emerald-400 shadow'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <ListChecks className="h-3.5 w-3.5" /> Treinos & Zonas
            </button>
            <button
              onClick={() => setAbaAtiva('ANALYTICS')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                abaAtiva === 'ANALYTICS'
                  ? 'bg-zinc-800 text-emerald-400 shadow'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" /> Analytics
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-lg space-y-5 px-4 pt-4">
        {abaAtiva === 'ANALYTICS' ? (
          <AnalyticsTab dados={analytics} />
        ) : (
          <>
            <ZonasStrip dados={zonas} onAtualizado={carregarDados} />

            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-zinc-300">Sessões Recentes & Planejadas</h2>

              {sessoes.map((s) => {
                const concluido = s.status === 'CONCLUIDO';
                const falhou = s.status === 'FALHOU';

                return (
                  <article
                    key={s.id}
                    onClick={() => setSessaoCheckin(s)}
                    className="cursor-pointer rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 transition hover:border-zinc-700"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                            {s.dataTreino ? s.dataTreino.slice(0, 10) : s.semanaLabel}
                          </span>
                          {s.stravaActivityId && (
                            <span className="rounded bg-orange-500/20 px-1.5 py-0.5 text-[10px] font-bold text-orange-400">
                              STRAVA
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-white mt-0.5">
                          {s.tipoTreino}{' '}
                          {s.distanciaPlanejadaKm ? `• ${s.distanciaPlanejadaKm} km` : ''}
                        </h3>
                      </div>

                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          concluido
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : falhou
                            ? 'bg-rose-500/15 text-rose-400'
                            : 'bg-sky-500/15 text-sky-400'
                        }`}
                      >
                        {concluido ? 'Concluído' : falhou ? 'Não feito' : 'Planejado'}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                      {s.paceAlvoFormatado && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-zinc-500" /> Alvo: {s.paceAlvoFormatado}
                        </span>
                      )}
                      {s.paceFeitoFormatado && (
                        <span className="flex items-center gap-1 font-semibold text-emerald-400">
                          <Check className="h-3.5 w-3.5" /> Feito: {s.paceFeitoFormatado}
                        </span>
                      )}
                      {s.rpe && (
                        <span className="flex items-center gap-1 text-amber-400">
                          <Flame className="h-3.5 w-3.5" /> RPE {s.rpe}/10
                        </span>
                      )}
                      {s.local && (
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-zinc-500" /> {s.local}
                        </span>
                      )}
                    </div>

                    {s.blocos.length > 0 && (
                      <div className="mt-3 space-y-1 rounded-xl bg-zinc-950/90 p-2.5 border border-zinc-800/80">
                        {s.blocos.map((b) => (
                          <div key={b.id} className="text-xs text-zinc-300">
                            <span className="font-mono text-[10px] font-bold text-emerald-400 mr-1.5">
                              [{b.fase.slice(0, 3)}]
                            </span>
                            {b.descricao}
                          </div>
                        ))}
                      </div>
                    )}

                    {s.tags.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {s.tags.map((t) => (
                          <span
                            key={t.id}
                            className="rounded-md bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-300"
                          >
                            ⚠️ {t.categoria}: {t.descricao}
                          </span>
                        ))}
                      </div>
                    )}

                    {s.observacoes && s.blocos.length === 0 && (
                      <p className="mt-2 text-xs text-zinc-500">{s.observacoes}</p>
                    )}
                  </article>
                );
              })}
            </section>
          </>
        )}
      </div>

      <GeradorModal
        aberto={geradorAberto}
        onFechar={() => setGeradorAberto(false)}
        onGerado={carregarDados}
      />

      <CheckinModal
        sessao={sessaoCheckin}
        onFechar={() => setSessaoCheckin(null)}
        onSalvo={carregarDados}
      />
    </main>
  );
}
