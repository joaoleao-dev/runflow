'use client';

import { useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { API_URL, SessaoCorrida, paceToSeconds } from '../lib/api';

const TAGS_OPCOES = [
  { label: 'Sem dor / Normal', categoria: null },
  { label: 'Canelite', categoria: 'CANELITE' },
  { label: 'Dor articular / Joelho', categoria: 'DOR_ARTICULAR' },
  { label: 'Gripe / Cansaço', categoria: 'DOENCA' },
  { label: 'Recorde Pessoal (RP)', categoria: 'RECORDE' },
] as const;

export function CheckinModal({
  sessao,
  onFechar,
  onSalvo,
}: {
  sessao: SessaoCorrida | null;
  onFechar: () => void;
  onSalvo: () => void;
}) {
  const [status, setStatus] = useState<'CONCLUIDO' | 'FALHOU'>('CONCLUIDO');
  const [distancia, setDistancia] = useState(String(sessao?.distanciaPlanejadaKm ?? '5'));
  const [paceStr, setPaceStr] = useState(
    sessao?.paceFeitoFormatado?.replace('/km', '') ?? '5:00'
  );
  const [rpe, setRpe] = useState(7);
  const [tagIdx, setTagIdx] = useState(0);
  const [obs, setObs] = useState('');
  const [salvando, setSalvando] = useState(false);

  if (!sessao) return null;

  async function handleSalvar(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      const tagSelecionada = TAGS_OPCOES[tagIdx];
      await fetch(`${API_URL}/sessoes/${sessao!.id}/concluir`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          distanciaRealizadaKm: status === 'CONCLUIDO' ? Number(distancia) : 0,
          paceFeitoSeg: status === 'CONCLUIDO' ? paceToSeconds(paceStr) : undefined,
          rpe,
          observacoes: obs || undefined,
          ...(tagSelecionada.categoria
            ? {
                tagAlerta: {
                  categoria: tagSelecionada.categoria,
                  descricao: obs || tagSelecionada.label,
                },
              }
            : {}),
        }),
      });
      onSalvo();
      onFechar();
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            <h3 className="text-base font-bold text-white">
              Check-in: {sessao.tipoTreino}
            </h3>
          </div>
          <button onClick={onFechar} className="text-zinc-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSalvar} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setStatus('CONCLUIDO')}
              className={`rounded-xl py-2 text-xs font-bold border ${
                status === 'CONCLUIDO'
                  ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                  : 'border-zinc-800 bg-zinc-950 text-zinc-400'
              }`}
            >
              ✅ Concluído
            </button>
            <button
              type="button"
              onClick={() => setStatus('FALHOU')}
              className={`rounded-xl py-2 text-xs font-bold border ${
                status === 'FALHOU'
                  ? 'border-rose-500 bg-rose-500/20 text-rose-300'
                  : 'border-zinc-800 bg-zinc-950 text-zinc-400'
              }`}
            >
              ❌ Não realizado
            </button>
          </div>

          {status === 'CONCLUIDO' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Distância feita (km)</label>
                <input
                  type="number"
                  step="0.01"
                  value={distancia}
                  onChange={(e) => setDistancia(e.target.value)}
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Pace médio (mm:ss)</label>
                <input
                  type="text"
                  value={paceStr}
                  onChange={(e) => setPaceStr(e.target.value)}
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white"
                  required
                />
              </div>
            </div>
          )}

          <div>
            <div className="flex justify-between text-xs text-zinc-400 mb-1">
              <span>Percepção de Esforço (RPE)</span>
              <span className="font-bold text-emerald-400">{rpe}/10</span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              value={rpe}
              onChange={(e) => setRpe(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">Feedback físico (ajusta a próxima semana)</label>
            <div className="flex flex-wrap gap-1.5">
              {TAGS_OPCOES.map((t, idx) => (
                <button
                  type="button"
                  key={t.label}
                  onClick={() => setTagIdx(idx)}
                  className={`rounded-full px-3 py-1 text-xs border ${
                    tagIdx === idx
                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Observações rápidas</label>
            <input
              type="text"
              placeholder="Ex: vento forte, subidas em Malhador..."
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white"
            />
          </div>

          <button
            type="submit"
            disabled={salvando}
            className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400"
          >
            {salvando ? 'Salvando...' : 'Confirmar Registro'}
          </button>
        </form>
      </div>
    </div>
  );
}
