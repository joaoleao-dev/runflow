import { PrismaClient, ZonaTreino } from '@prisma/client';
import { formatPace } from '../lib/pace.js';

export interface GerarSemanaInput {
  semanaLabel: string;
  diasDisponiveis: string[];
  diasPernaAcademia?: string[];
  volumeAlvoManualKm?: number;
  incluirTeste3km?: boolean;
}

type ModoSemana = 'NORMAL' | 'REENTRADA' | 'PROTECAO' | 'POLIMENTO';

function toUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T12:00:00Z`);
}

function diffDays(dateStrA: string, dateStrB: string): number {
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.round((toUtcDate(dateStrB).getTime() - toUtcDate(dateStrA).getTime()) / msPerDay);
}

function getZoneMap(zonas: ZonaTreino[]) {
  const map: Record<string, ZonaTreino> = {};
  for (const z of zonas) map[z.zona] = z;
  return map;
}

export async function gerarSemanaTreino(prisma: PrismaClient, input: GerarSemanaInput) {
  const diasOrdenados = [...new Set(input.diasDisponiveis)].sort();
  if (diasOrdenados.length === 0) {
    throw new Error('Informe ao menos um dia disponível para treino.');
  }

  const primeiraData = diasOrdenados[0];
  const ultimaData = diasOrdenados[diasOrdenados.length - 1];

  const [cicloAtivo, ultimoTeste] = await Promise.all([
    prisma.cicloTreinamento.findFirst({ where: { ativo: true } }),
    prisma.testeReferencia.findFirst({
      orderBy: { dataTeste: 'desc' },
      include: { zonas: true },
    }),
  ]);

  if (!ultimoTeste || ultimoTeste.zonas.length === 0) {
    throw new Error('Nenhum teste de referência encontrado para calcular zonas.');
  }

  const z = getZoneMap(ultimoTeste.zonas);

  if (input.diasPernaAcademia?.length) {
    for (const d of input.diasPernaAcademia) {
      await prisma.sessaoAcademia.create({
        data: { dataTreino: toUtcDate(d), grupamento: 'INFERIORES', intensidade: 'MODERADA' },
      });
    }
  }

  const treinosAcademia = await prisma.sessaoAcademia.findMany({
    where: {
      grupamento: 'INFERIORES',
      dataTreino: {
        gte: new Date(toUtcDate(primeiraData).getTime() - 2 * 86400000),
        lte: toUtcDate(ultimaData),
      },
    },
  });

  const datasPerna = new Set([
    ...(input.diasPernaAcademia ?? []),
    ...treinosAcademia.map((a) => a.dataTreino.toISOString().slice(0, 10)),
  ]);

  const isDiaSeguroIntensidade = (dia: string) => {
    for (const diaPerna of datasPerna) {
      const delta = diffDays(diaPerna, dia);
      if (delta === 0 || delta === 1) return false;
    }
    return true;
  };

  const limiteHistorico = new Date(toUtcDate(primeiraData).getTime() - 21 * 86400000);
  const sessoesRecentes = await prisma.sessaoCorrida.findMany({
    where: { dataTreino: { gte: limiteHistorico, lt: toUtcDate(primeiraData) } },
    include: { tags: true },
    orderBy: { dataTreino: 'desc' },
  });

  const concluidas = sessoesRecentes.filter((s) => s.status === 'CONCLUIDO');
  const ultimaConcluida = concluidas[0];
  const diasSemCorrer = ultimaConcluida?.dataTreino
    ? diffDays(ultimaConcluida.dataTreino.toISOString().slice(0, 10), primeiraData)
    : 30;

  const tagsRecentes = sessoesRecentes.flatMap((s) => s.tags.map((t) => t.categoria));
  const temLesao = tagsRecentes.includes('CANELITE') || tagsRecentes.includes('DOR_ARTICULAR');
  const temDoenca = tagsRecentes.includes('DOENCA');

  const dataProvaStr = cicloAtivo?.dataProva
    ? cicloAtivo.dataProva.toISOString().slice(0, 10)
    : null;
  const diasParaProva = dataProvaStr ? diffDays(primeiraData, dataProvaStr) : null;

  let modo: ModoSemana = 'NORMAL';
  if (diasParaProva !== null && diasParaProva >= 0 && diasParaProva <= 10) {
    modo = 'POLIMENTO';
  } else if (temLesao) {
    modo = 'PROTECAO';
  } else if (diasSemCorrer > 14 || temDoenca) {
    modo = 'REENTRADA';
  }

  const volumeUltimaSemana = concluidas
    .slice(0, 4)
    .reduce((acc, s) => acc + (s.distanciaRealizadaKm ?? s.distanciaPlanejadaKm ?? 0), 0);

  let volumeAlvoKm = input.volumeAlvoManualKm ?? (volumeUltimaSemana > 0 ? volumeUltimaSemana * 1.07 : 22);
  if (!input.volumeAlvoManualKm) {
    if (modo === 'POLIMENTO') volumeAlvoKm = Math.max(12, volumeAlvoKm * 0.65);
    if (modo === 'PROTECAO') volumeAlvoKm = Math.max(14, volumeAlvoKm * 0.8);
    if (modo === 'REENTRADA') volumeAlvoKm = Math.min(20, diasOrdenados.length * 5);
  }
  volumeAlvoKm = Math.round(volumeAlvoKm * 10) / 10;

  const planoPorDia = new Map<
    string,
    {
      tipoTreino: string;
      distanciaKm: number;
      paceMin: number;
      paceMax: number;
      observacoes: string;
      blocos: { ordem: number; fase: string; descricao: string; paceAlvoSegKm: number | null }[];
    }
  >();

  if (dataProvaStr && diasOrdenados.includes(dataProvaStr)) {
    const distProva = cicloAtivo?.distanciaAlvoKm ?? 5;
    const paceProva = cicloAtivo?.paceAlvoSegKm ?? z['Z4'].paceMinSegKm;
    planoPorDia.set(dataProvaStr, {
      tipoTreino: 'Prova',
      distanciaKm: distProva,
      paceMin: paceProva - 5,
      paceMax: paceProva,
      observacoes: `📍${cicloAtivo?.nome ?? 'Prova Alvo'}`,
      blocos: [
        { ordem: 1, fase: 'AQUECIMENTO', descricao: '10 min trote leve + 2 acelerações de 80m', paceAlvoSegKm: z['Z1'].paceMinSegKm },
        { ordem: 2, fase: 'PRINCIPAL', descricao: `${distProva} km ritmo de competição`, paceAlvoSegKm: paceProva },
      ],
    });
  }

  const diasRestantes = () =>
    diasOrdenados.filter((d) => {
      if (planoPorDia.has(d)) return false;
      if (dataProvaStr && diffDays(d, dataProvaStr) === 1) return false;
      return true;
    });

  if (modo !== 'POLIMENTO') {
    const candidatosLongao = diasRestantes().filter((d) => isDiaSeguroIntensidade(d));
    const diaLongao = candidatosLongao[candidatosLongao.length - 1] ?? diasRestantes().pop();
    if (diaLongao) {
      const distLongao = Math.round(Math.min(18, Math.max(6, volumeAlvoKm * 0.34)));
      planoPorDia.set(diaLongao, {
        tipoTreino: 'Longão',
        distanciaKm: distLongao,
        paceMin: z['Z2'].paceMinSegKm,
        paceMax: z['Z1'].paceMinSegKm,
        observacoes: 'Rodagem longa aeróbica controlada',
        blocos: [
          { ordem: 1, fase: 'PRINCIPAL', descricao: `${distLongao} km contínuos em Z2`, paceAlvoSegKm: z['Z2'].paceMinSegKm },
        ],
      });
    }
  }

  const longeDeIntensidade = (dia: string) => {
    for (const [d, treino] of planoPorDia.entries()) {
      if (['Tiro', 'Fartlek', 'Progressivo', 'Longão', 'Prova', 'Teste'].includes(treino.tipoTreino)) {
        if (Math.abs(diffDays(d, dia)) < 2) return false;
      }
    }
    return true;
  };

  const diaQualidade1 = diasRestantes().find((d) => isDiaSeguroIntensidade(d) && longeDeIntensidade(d));
  if (diaQualidade1) {
    if (input.incluirTeste3km) {
      planoPorDia.set(diaQualidade1, {
        tipoTreino: 'Teste',
        distanciaKm: 5.5,
        paceMin: z['Z5'].paceMaxSegKm,
        paceMax: z['Z4'].paceMinSegKm,
        observacoes: 'AQ(12 min) | Teste 3 km progressivo | DEQ(5 min)',
        blocos: [
          { ordem: 1, fase: 'AQUECIMENTO', descricao: '12 min trote leve + 2x 80m', paceAlvoSegKm: z['Z1'].paceMinSegKm },
          { ordem: 2, fase: 'PRINCIPAL', descricao: '3 km controle de ritmo (calibração de zonas)', paceAlvoSegKm: z['Z5'].paceMaxSegKm },
          { ordem: 3, fase: 'DESAQUECIMENTO', descricao: '5 min caminhada/trote leve', paceAlvoSegKm: z['Z1'].paceMinSegKm },
        ],
      });
    } else if (modo === 'POLIMENTO') {
      const paceProva = cicloAtivo?.paceAlvoSegKm ?? z['Z4'].paceMinSegKm;
      planoPorDia.set(diaQualidade1, {
        tipoTreino: 'Tiro',
        distanciaKm: 6.5,
        paceMin: paceProva - 5,
        paceMax: paceProva,
        observacoes: 'AQ(1,5 km) | 4x 1000m ritmo de prova (2 min trote) | DEQ(1 km)',
        blocos: [
          { ordem: 1, fase: 'AQUECIMENTO', descricao: '1,5 km trote leve', paceAlvoSegKm: z['Z1'].paceMinSegKm },
          { ordem: 2, fase: 'PRINCIPAL', descricao: '4 x 1000m ritmo de prova (pausa 2 min trote)', paceAlvoSegKm: paceProva },
          { ordem: 3, fase: 'DESAQUECIMENTO', descricao: '1 km trote solto', paceAlvoSegKm: z['Z1'].paceMinSegKm },
        ],
      });
    } else if (modo === 'NORMAL') {
      planoPorDia.set(diaQualidade1, {
        tipoTreino: 'Tiro',
        distanciaKm: 7.0,
        paceMin: z['Z5'].paceMinSegKm,
        paceMax: z['Z5'].paceMaxSegKm,
        observacoes: 'AQ(1,5 km) | 10x 400m Z5 (90s pausa) | DEQ(1 km)',
        blocos: [
          { ordem: 1, fase: 'AQUECIMENTO', descricao: '1,5 km trote leve', paceAlvoSegKm: z['Z1'].paceMinSegKm },
          { ordem: 2, fase: 'PRINCIPAL', descricao: '10 x 400m em Z5 (descanso 90s parado/trote)', paceAlvoSegKm: z['Z5'].paceMaxSegKm },
          { ordem: 3, fase: 'DESAQUECIMENTO', descricao: '1 km trote leve', paceAlvoSegKm: z['Z1'].paceMinSegKm },
        ],
      });
    }
  }

  if (diasOrdenados.length >= 4 && modo === 'NORMAL') {
    const diaQualidade2 = diasRestantes().find((d) => isDiaSeguroIntensidade(d) && longeDeIntensidade(d));
    if (diaQualidade2) {
      planoPorDia.set(diaQualidade2, {
        tipoTreino: 'Fartlek',
        distanciaKm: 7.0,
        paceMin: z['Z4'].paceMinSegKm,
        paceMax: z['Z2'].paceMinSegKm,
        observacoes: 'AQ(1,5 km) | 6x (500m Z4 + 500m Z2) | DEQ(1 km)',
        blocos: [
          { ordem: 1, fase: 'AQUECIMENTO', descricao: '1,5 km trote leve', paceAlvoSegKm: z['Z1'].paceMinSegKm },
          { ordem: 2, fase: 'PRINCIPAL', descricao: '6x (500m forte em Z4 + 500m moderado em Z2)', paceAlvoSegKm: z['Z4'].paceMinSegKm },
          { ordem: 3, fase: 'DESAQUECIMENTO', descricao: '1 km trote leve', paceAlvoSegKm: z['Z1'].paceMinSegKm },
        ],
      });
    }
  }

  const kmJaAlocados = [...planoPorDia.values()].reduce((acc, s) => acc + s.distanciaKm, 0);
  const sobraDias = diasRestantes();
  const kmPorDiaBase =
    sobraDias.length > 0
      ? Math.max(3, Math.min(8, Math.round(((volumeAlvoKm - kmJaAlocados) / sobraDias.length) * 2) / 2))
      : 5;

  for (const dia of sobraDias) {
    const posPerna = !isDiaSeguroIntensidade(dia);
    const tipo = posPerna || modo === 'POLIMENTO' ? 'Regenerativo' : 'Rodagem';
    const zonaEscolhida = tipo === 'Regenerativo' ? z['Z1'] : z['Z2'];

    planoPorDia.set(dia, {
      tipoTreino: tipo,
      distanciaKm: modo === 'POLIMENTO' ? Math.min(4, kmPorDiaBase) : kmPorDiaBase,
      paceMin: zonaEscolhida.paceMinSegKm,
      paceMax: zonaEscolhida.paceMaxSegKm + 15,
      observacoes: posPerna
        ? 'Rodagem regenerativa leve (pós-treino de pernas na academia)'
        : 'Rodagem aeróbica contínua',
      blocos: [
        {
          ordem: 1,
          fase: 'PRINCIPAL',
          descricao: `${modo === 'POLIMENTO' ? Math.min(4, kmPorDiaBase) : kmPorDiaBase} km contínuos leves`,
          paceAlvoSegKm: zonaEscolhida.paceMinSegKm,
        },
      ],
    });
  }

  const sessoesCriadas = await prisma.$transaction(
    diasOrdenados
      .filter((d) => planoPorDia.has(d))
      .map((dia) => {
        const item = planoPorDia.get(dia)!;
        return prisma.sessaoCorrida.create({
          data: {
            cicloId: cicloAtivo?.id ?? null,
            semanaLabel: input.semanaLabel,
            dataTreino: toUtcDate(dia),
            tipoTreino: item.tipoTreino,
            distanciaRaw: `${item.distanciaKm} km`,
            distanciaPlanejadaKm: item.distanciaKm,
            paceAlvoMinSeg: item.paceMin,
            paceAlvoMaxSeg: item.paceMax,
            observacoes: item.observacoes,
            status: 'PLANEJADO',
            blocos: { create: item.blocos },
          },
          include: { blocos: true },
        });
      })
  );

  return {
    semanaLabel: input.semanaLabel,
    modoAplicado: modo,
    volumeTotalPlanejadoKm: sessoesCriadas.reduce((acc, s) => acc + (s.distanciaPlanejadaKm ?? 0), 0),
    sessoes: sessoesCriadas.map((s) => ({
      id: s.id,
      data: s.dataTreino?.toISOString().slice(0, 10),
      tipoTreino: s.tipoTreino,
      distanciaKm: s.distanciaPlanejadaKm,
      paceAlvo: s.paceAlvoMinSeg
        ? `${formatPace(s.paceAlvoMinSeg)} ~ ${formatPace(s.paceAlvoMaxSeg ?? s.paceAlvoMinSeg)}`
        : null,
      observacoes: s.observacoes,
      blocos: s.blocos,
    })),
  };
}
