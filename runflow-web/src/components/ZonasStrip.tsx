'use client';

import { useState } from 'react';
import { Activity, Plus } from 'lucide-react';
import { API_URL, ZonasResponse, paceToSeconds } from '../lib/api';

export function ZonasStrip({
  dados,
  onAtualizado,
}: {
  dados: ZonasResponse;
  onAtualizado: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [dataTeste, setDataTeste] = useState(() => new Date().toISOString().slice(0, 10));
  const [distanciaKm, setDistanciaKm] = useState('3');
  const [tempoTotal, setTempoTotal] = useState('13:30');
  const [salvando, setSalvando] = useState(false);

  async function salvarTeste(e: React.FormEvent) {
    e.preventDefault();
    const tempoTotalSeg = paceToSeconds(tempoTotal);
    if (!tempoTotalSeg) return alert('Use o formato mm:ss (ex: 13:30)');

    setSalvando(true);
    try {
      await fetch(`${API_URL}/testes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dataTeste,
          tipo: Number(distanciaKm) === 3 ? 'TESTE_3KM' : 'PROVA_5KM',
          distanciaKm: Number(distanciaKm),
          tempoTotalSeg,
        }),
      });
      setAberto(false);
      onAtualizado();
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-zinc-100">Zonas de Treino</h2>
          {dados.teste && (
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
              Base: {dados.teste.distanciaKm}km @ {dados.teste.paceMedio}
            </span>
          )}
        </div>
        <button
          onClick={() => setAberto(!aberto)}
          className="flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-400 hover:bg-emerald-500/25"
        >
          <Plus className="h-3.5 w-3.5" /> Novo Teste
        </button>
      </div>

      {aberto && (
        <form onSubmit={salvarTeste} className="mb-4 grid grid-cols-3 gap-2 rounded-xl bg-zinc-950 p-3 border border-zinc-800">
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">Data</label>
            <input
              type="date"
              value={dataTeste}
              onChange={(e) => setDataTeste(e.target.value)}
              className="w-full rounded-lg bg-zinc-900 border border-zinc-700 px-2 py-1.5 text-xs text-white"
              required
            />
          </div>
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">Distância (km)</label>
            <input
              type="number"
              step="0.1"
              value={distanciaKm}
              onChange={(e) => setDistanciaKm(e.target.value)}
              className="w-full rounded-lg bg-zinc-900 border border-zinc-700 px-2 py-1.5 text-xs text-white"
              required
            />
          </div>
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">Tempo (mm:ss)</label>
            <input
              type="text"
              placeholder="13:30"
              value={tempoTotal}
              onChange={(e) => setTempoTotal(e.target.value)}
              className="w-full rounded-lg bg-zinc-900 border border-zinc-700 px-2 py-1.5 text-xs text-white"
              required
            />
          </div>
          <button
            type="submit"
            disabled={salvando}
            className="col-span-3 mt-1 rounded-lg bg-emerald-500 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {salvando ? 'Recalculando...' : 'Salvar Teste e Recalcular Zonas'}
          </button>
        </form>
      )}

      <div className="flex gap-2 overflow-x-auto pb-1">
        {dados.zonas?.map((z) => (
          <div
            key={z.zona}
            className="min-w-[112px] shrink-0 rounded-xl border border-zinc-800 bg-zinc-950 p-2.5"
          >
            <div className="text-xs font-bold text-emerald-400">{z.zona}</div>
            <div className="text-xs font-mono font-semibold text-zinc-100 mt-0.5">{z.pace}</div>
            <div className="text-[10px] text-zinc-500 truncate mt-0.5">{z.descricao}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
