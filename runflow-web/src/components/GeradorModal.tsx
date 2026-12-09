'use client';

import { useState } from 'react';
import { CalendarPlus, Dumbbell, X } from 'lucide-react';
import { API_URL } from '../lib/api';

function proximosSeteDias() {
  const dias: { iso: string; label: string }[] = [];
  const nomes = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const iso = d.toISOString().slice(0, 10);
    const diaMes = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    dias.push({ iso, label: `${nomes[d.getDay()]} ${diaMes}` });
  }
  return dias;
}

export function GeradorModal({
  aberto,
  onFechar,
  onGerado,
}: {
  aberto: boolean;
  onFechar: () => void;
  onGerado: () => void;
}) {
  const diasSemana = proximosSeteDias();
  const [semanaLabel, setSemanaLabel] = useState('SEMANA ATUAL');
  const [diasCorrida, setDiasCorrida] = useState<string[]>([]);
  const [diasPerna, setDiasPerna] = useState<string[]>([]);
  const [incluirTeste3km, setIncluirTeste3km] = useState(false);
  const [carregando, setCarregando] = useState(false);

  if (!aberto) return null;

  const toggleItem = (lista: string[], setLista: (v: string[]) => void, iso: string) => {
    setLista(lista.includes(iso) ? lista.filter((x) => x !== iso) : [...lista, iso]);
  };

  async function handleGerar(e: React.FormEvent) {
    e.preventDefault();
    if (diasCorrida.length === 0) return alert('Selecione ao menos 1 dia de corrida.');

    setCarregando(true);
    try {
      const res = await fetch(`${API_URL}/semanas/gerar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          semanaLabel,
          diasDisponiveis: diasCorrida,
          diasPernaAcademia: diasPerna,
          incluirTeste3km,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      onGerado();
      onFechar();
    } catch (err) {
      alert(`Erro ao gerar semana: ${err}`);
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <CalendarPlus className="h-5 w-5 text-emerald-400" />
            <h3 className="text-base font-bold text-white">Gerar Semana Inteligente</h3>
          </div>
          <button onClick={onFechar} className="text-zinc-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleGerar} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1">Identificação da Semana</label>
            <input
              type="text"
              value={semanaLabel}
              onChange={(e) => setSemanaLabel(e.target.value)}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-2">
              1. Dias disponíveis para correr
            </label>
            <div className="grid grid-cols-4 gap-2">
              {diasSemana.map((d) => {
                const ativo = diasCorrida.includes(d.iso);
                return (
                  <button
                    type="button"
                    key={d.iso}
                    onClick={() => toggleItem(diasCorrida, setDiasCorrida, d.iso)}
                    className={`rounded-xl py-2 text-xs font-medium border transition ${
                      ativo
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-300 mb-2">
              <Dumbbell className="h-3.5 w-3.5 text-amber-400" />
              2. Dias de treino de Perna na academia (bloqueia tiros no D+1)
            </label>
            <div className="grid grid-cols-4 gap-2">
              {diasSemana.map((d) => {
                const ativo = diasPerna.includes(d.iso);
                return (
                  <button
                    type="button"
                    key={d.iso}
                    onClick={() => toggleItem(diasPerna, setDiasPerna, d.iso)}
                    className={`rounded-xl py-2 text-xs font-medium border transition ${
                      ativo
                        ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={incluirTeste3km}
              onChange={(e) => setIncluirTeste3km(e.target.checked)}
              className="rounded border-zinc-700 bg-zinc-950 text-emerald-500"
            />
            Incluir teste controlado de 3 km para recalibrar zonas
          </label>

          <button
            type="submit"
            disabled={carregando}
            className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {carregando ? 'Montando grade...' : 'Gerar Treinos da Semana'}
          </button>
        </form>
      </div>
    </div>
  );
}
