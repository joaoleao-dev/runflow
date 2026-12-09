import { PrismaClient } from '@prisma/client';
import { formatPace } from '../lib/pace.js';

const ZONE_OFFSETS = [
  { zona: 'Z1', descricao: 'Aquecimento e Desaquecimento', minOffset: 90, maxOffset: 90 },
  { zona: 'Z2', descricao: 'Rodagem e Corrida Longa', minOffset: 60, maxOffset: 60 },
  { zona: 'Z3', descricao: 'Tempo Run (até 1h)', minOffset: 30, maxOffset: 45 },
  { zona: 'LL', descricao: 'Limiar de Lactato', minOffset: 17, maxOffset: 17 },
  { zona: 'Z4', descricao: 'Fartlek / Ritmo de Prova', minOffset: 15, maxOffset: 15 },
  { zona: 'Z5', descricao: 'Treino Intervalado (Tiros)', minOffset: -15, maxOffset: 0 },
];

export async function registrarTesteECalcularZonas(
  prisma: PrismaClient,
  params: {
    dataTeste: Date;
    tipo: 'TESTE_3KM' | 'TESTE_12MIN' | 'PROVA_5KM';
    distanciaKm: number;
    tempoTotalSeg: number;
    origem?: string;
  }
) {
  const paceMedioSegKm = Math.round(params.tempoTotalSeg / params.distanciaKm);
  const paceEquivalente3k = Math.round(
    paceMedioSegKm * Math.pow(3 / params.distanciaKm, 0.06)
  );

  const teste = await prisma.testeReferencia.create({
    data: {
      dataTeste: params.dataTeste,
      tipo: params.tipo,
      distanciaKm: params.distanciaKm,
      tempoTotalSeg: params.tempoTotalSeg,
      paceMedioSegKm,
      origem: params.origem ?? 'MANUAL',
      zonas: {
        create: ZONE_OFFSETS.map((z) => ({
          zona: z.zona,
          descricao: z.descricao,
          paceMinSegKm: paceEquivalente3k + z.minOffset,
          paceMaxSegKm: paceEquivalente3k + z.maxOffset,
        })),
      },
    },
    include: { zonas: true },
  });

  return {
    ...teste,
    paceMedioFormatado: formatPace(teste.paceMedioSegKm),
    zonasFormatadas: teste.zonas.map((z) => ({
      zona: z.zona,
      descricao: z.descricao,
      faixa:
        z.paceMinSegKm === z.paceMaxSegKm
          ? formatPace(z.paceMinSegKm)
          : `${formatPace(z.paceMinSegKm)} ~ ${formatPace(z.paceMaxSegKm)}`,
    })),
  };
}
