import { PrismaClient } from '@prisma/client';
import { formatPace } from '../lib/pace.js';

function getIsoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-S${String(weekNo).padStart(2, '0')}`;
}

export async function obterAnalytics(prisma: PrismaClient) {
  const sessoes = await prisma.sessaoCorrida.findMany({
    where: { dataTreino: { not: null } },
    include: { tags: true },
    orderBy: { dataTreino: 'asc' },
  });

  const concluidas = sessoes.filter((s) => s.status === 'CONCLUIDO');
  const falhadas = sessoes.filter((s) => s.status === 'FALHOU');
  const totalAvaliadas = concluidas.length + falhadas.length;
  const taxaAderencia =
    totalAvaliadas > 0 ? Math.round((concluidas.length / totalAvaliadas) * 1000) / 10 : 100;

  const volumeTotalKm =
    Math.round(
      concluidas.reduce((acc, s) => acc + (s.distanciaRealizadaKm ?? 0), 0) * 10
    ) / 10;

  const mapaSemanas = new Map<
    string,
    { semana: string; planejadoKm: number; realizadoKm: number; concluidos: number; total: number }
  >();

  for (const s of sessoes) {
    if (!s.dataTreino) continue;
    const chave = getIsoWeekKey(s.dataTreino);
    const atual = mapaSemanas.get(chave) ?? {
      semana: chave,
      planejadoKm: 0,
      realizadoKm: 0,
      concluidos: 0,
      total: 0,
    };

    atual.planejadoKm += s.distanciaPlanejadaKm ?? 0;
    if (s.status === 'CONCLUIDO') {
      atual.realizadoKm += s.distanciaRealizadaKm ?? s.distanciaPlanejadaKm ?? 0;
      atual.concluidos += 1;
    }
    if (s.status !== 'PLANEJADO') {
      atual.total += 1;
    }

    mapaSemanas.set(chave, atual);
  }

  const volumeSemanal = [...mapaSemanas.values()].slice(-12).map((item) => ({
    ...item,
    planejadoKm: Math.round(item.planejadoKm * 10) / 10,
    realizadoKm: Math.round(item.realizadoKm * 10) / 10,
  }));

  const provas5k = concluidas
    .filter((s) => {
      const dist = s.distanciaRealizadaKm ?? s.distanciaPlanejadaKm ?? 0;
      const ehProvaOuSimulado = ['Prova', 'Simulado'].includes(s.tipoTreino);
      return ehProvaOuSimulado && dist >= 4.5 && dist <= 6.0 && s.paceFeitoSeg !== null;
    })
    .map((s) => ({
      id: s.id,
      data: s.dataTreino!.toISOString().slice(0, 10),
      local: s.local ?? s.tipoTreino,
      distanciaKm: s.distanciaRealizadaKm ?? s.distanciaPlanejadaKm ?? 5,
      paceSegKm: s.paceFeitoSeg!,
      paceFormatado: formatPace(s.paceFeitoSeg!),
    }));

  const melhorPace5kSeg =
    provas5k.length > 0 ? Math.min(...provas5k.map((p) => p.paceSegKm)) : null;

  const mapaTipos = new Map<string, { tipo: string; sessoes: number; km: number }>();
  for (const s of concluidas) {
    const atual = mapaTipos.get(s.tipoTreino) ?? { tipo: s.tipoTreino, sessoes: 0, km: 0 };
    atual.sessoes += 1;
    atual.km = Math.round((atual.km + (s.distanciaRealizadaKm ?? 0)) * 10) / 10;
    mapaTipos.set(s.tipoTreino, atual);
  }

  const distribuicaoTipos = [...mapaTipos.values()].sort((a, b) => b.km - a.km);

  const contagemTags: Record<string, number> = {};
  for (const s of sessoes) {
    for (const t of s.tags) {
      contagemTags[t.categoria] = (contagemTags[t.categoria] ?? 0) + 1;
    }
  }

  return {
    resumo: {
      volumeTotalKm,
      taxaAderencia,
      totalConcluidas: concluidas.length,
      totalFalhadas: falhadas.length,
      melhorPace5k: melhorPace5kSeg ? formatPace(melhorPace5kSeg) : null,
      totalProvas5k: provas5k.length,
    },
    volumeSemanal,
    provas5k,
    distribuicaoTipos,
    contagemTags,
  };
}
