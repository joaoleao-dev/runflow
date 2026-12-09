'use client';

import { useState } from 'react';
import { Award, BarChart3, CheckCircle2, Flame, TrendingDown } from 'lucide-react';
import { AnalyticsResponse } from '../lib/api';

export function AnalyticsTab({ dados }: { dados: AnalyticsResponse | null }) {
  const [semanaSelecionada, setSemanaSelecionada] = useState<number | null>(null);
  const [provaSelecionada, setProvaSelecionada] = useState<number | null>(null);

  if (!dados) {
    return <div className="py-12 text-center text-sm text-zinc-500">Carregando métricas...</div>;
  }

  const { resumo, volumeSemanal, provas5k, distribuicaoTipos, contagemTags } = dados;

  const maxKm = Math.max(
    10,
    ...volumeSemanal.map((s) => Math.max(s.planejadoKm, s.realizadoKm))
  );

  const paces = provas5k.map((p) => p.paceSegKm);
  const metaSub25Seg = 299;
  const minPace = Math.min(250, ...paces) - 8;
  const maxPace = Math.max(metaSub25Seg + 10, ...paces) + 8;

  const svgW = 340;
  const svgH = 150;
  const padX = 24;
  const padY = 20;

  const getCoord = (idx: number, paceSeg: number) => {
    const x =
      provas5k.length === 1
        ? svgW / 2
        : padX + (idx / (provas5k.length - 1)) * (svgW - padX * 2);
    const ratio = (paceSeg - minPace) / (maxPace - minPace || 1);
    const y = padY + ratio * (svgH - padY * 2);
    return { x, y };
  };

  const yMetaSub25 =
    padY + ((metaSub25Seg - minPace) / (maxPace - minPace || 1)) * (svgH - padY * 2);

  const polylinePoints = provas5k
    .map((p, i) => {
      const { x, y } = getCoord(i, p.paceSegKm);
      return `${x},${y}`;
    })
    .join(' ');

  const semanaAtiva =
    semanaSelecionada !== null ? volumeSemanal[semanaSelecionada] : volumeSemanal.at(-1);
  const provaAtiva =
    provaSelecionada !== null ? provas5k[provaSelecionada] : provas5k.at(-1);

  const maxTipoKm = Math.max(1, ...distribuicaoTipos.map((t) => t.km));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3.5">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Taxa de Aderência
          </div>
          <div className="mt-1 text-2xl font-extrabold text-white">{resumo.taxaAderencia}%</div>
          <div className="mt-0.5 text-[11px] text-zinc-500">
            {resumo.totalConcluidas} feitos • {resumo.totalFalhadas} falhas
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3.5">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <Award className="h-3.5 w-3.5 text-amber-400" /> Recorde 5 km (RP)
          </div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-400">
            {resumo.melhorPace5k ?? '—'}
          </div>
          <div className="mt-0.5 text-[11px] text-zinc-500">
            {resumo.totalProvas5k} provas/simulados 5k
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3.5">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <Flame className="h-3.5 w-3.5 text-sky-400" /> Volume Acumulado
          </div>
          <div className="mt-1 text-2xl font-extrabold text-white">{resumo.volumeTotalKm} km</div>
          <div className="mt-0.5 text-[11px] text-zinc-500">Histórico completo</div>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3.5">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <BarChart3 className="h-3.5 w-3.5 text-purple-400" /> Alertas Registrados
          </div>
          <div className="mt-1 text-2xl font-extrabold text-white">
            {(contagemTags.CANELITE ?? 0) + (contagemTags.DOR_ARTICULAR ?? 0)}
          </div>
          <div className="mt-0.5 text-[11px] text-zinc-500">
            Canelite: {contagemTags.CANELITE ?? 0} • Dor: {contagemTags.DOR_ARTICULAR ?? 0}
          </div>
        </div>
      </div>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-bold text-white">Volume Semanal (km)</h3>
          {semanaAtiva && (
            <span className="rounded-lg bg-zinc-950 px-2.5 py-1 text-[11px] font-mono text-emerald-400 border border-zinc-800">
              {semanaAtiva.semana}: {semanaAtiva.realizadoKm} / {semanaAtiva.planejadoKm} km
            </span>
          )}
        </div>

        <div className="mt-4 flex h-36 items-end gap-1.5 pt-4">
          {volumeSemanal.map((s, idx) => {
            const hRealizado = Math.max(6, Math.round((s.realizadoKm / maxKm) * 100));
            const hPlanejado = Math.max(6, Math.round((s.planejadoKm / maxKm) * 100));
            const selecionada = semanaSelecionada === idx;

            return (
              <button
                type="button"
                key={s.semana}
                onClick={() => setSemanaSelecionada(idx)}
                className="group flex flex-1 flex-col items-center gap-1.5 focus:outline-none"
              >
                <div className="relative flex h-28 w-full items-end justify-center">
                  <div
                    style={{ height: `${hPlanejado}%` }}
                    className="absolute bottom-0 w-full max-w-[20px] rounded-t-md bg-zinc-800/80"
                  />
                  <div
                    style={{ height: `${hRealizado}%` }}
                    className={`relative z-10 w-full max-w-[20px] rounded-t-md transition-all ${
                      selecionada
                        ? 'bg-emerald-400'
                        : 'bg-emerald-500/80 group-hover:bg-emerald-400'
                    }`}
                  />
                </div>
                <span className="text-[9px] font-mono text-zinc-500">
                  {s.semana.split('-')[1]}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex items-center gap-4 text-[11px] text-zinc-500">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Realizado
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-zinc-800" /> Planejado
          </span>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <TrendingDown className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Evolução Pace — Provas 5 km</h3>
          </div>
          {provaAtiva && (
            <span className="text-[11px] font-mono text-emerald-400">
              {provaAtiva.paceFormatado}
            </span>
          )}
        </div>

        {provas5k.length > 0 ? (
          <>
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
              <line
                x1={padX}
                y1={yMetaSub25}
                x2={svgW - padX}
                y2={yMetaSub25}
                stroke="#f59e0b"
                strokeWidth="1"
                strokeDasharray="4 4"
                opacity="0.6"
              />
              <text
                x={svgW - padX}
                y={yMetaSub25 - 4}
                textAnchor="end"
                fill="#f59e0b"
                fontSize="9"
                fontFamily="monospace"
              >
                Meta Sub-25 (4:59/km)
              </text>

              {provas5k.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={polylinePoints}
                />
              )}

              {provas5k.map((p, i) => {
                const { x, y } = getCoord(i, p.paceSegKm);
                const ativo = provaSelecionada === i;
                return (
                  <g
                    key={p.id}
                    onClick={() => setProvaSelecionada(i)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={x}
                      cy={y}
                      r={ativo ? 6 : 4.5}
                      fill={ativo ? '#34d399' : '#10b981'}
                      stroke="#09090b"
                      strokeWidth="2"
                    />
                    <text
                      x={x}
                      y={y - 9}
                      textAnchor="middle"
                      fill="#e4e4e7"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {p.paceFormatado.replace('/km', '')}
                    </text>
                  </g>
                );
              })}
            </svg>

            {provaAtiva && (
              <div className="mt-2 rounded-xl bg-zinc-950 px-3 py-2 text-xs text-zinc-400 border border-zinc-800/80 flex justify-between">
                <span>
                  📍 <strong className="text-zinc-200">{provaAtiva.local}</strong> ({provaAtiva.distanciaKm} km)
                </span>
                <span className="font-mono text-zinc-500">{provaAtiva.data}</span>
              </div>
            )}
          </>
        ) : (
          <p className="py-6 text-center text-xs text-zinc-500">
            Nenhuma prova de 5 km concluída registrada ainda.
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4">
        <h3 className="text-sm font-bold text-white mb-3">Distribuição por Tipo de Treino</h3>
        <div className="space-y-2.5">
          {distribuicaoTipos.map((t) => {
            const pct = Math.round((t.km / maxTipoKm) * 100);
            return (
              <div key={t.tipo}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-zinc-200">
                    {t.tipo} <span className="text-zinc-500">({t.sessoes}x)</span>
                  </span>
                  <span className="font-mono text-zinc-400">{t.km} km</span>
                </div>
                <div className="h-2 w-full rounded-full bg-zinc-950 overflow-hidden">
                  <div
                    style={{ width: `${pct}%` }}
                    className="h-full rounded-full bg-emerald-500/80"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
