import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { PrismaClient } from '@prisma/client';
import { parseDistanceKm, parsePaceRange } from '../lib/pace.js';
import { registrarTesteECalcularZonas } from '../services/zones.service.js';

const prisma = new PrismaClient();

function extractTags(obs: string): { categoria: string; descricao: string }[] {
  const tags: { categoria: string; descricao: string }[] = [];
  const lower = obs.toLowerCase();

  if (lower.includes('canelite')) {
    tags.push({ categoria: 'CANELITE', descricao: obs });
  }
  if (lower.includes('joelho') || lower.includes('dor') || lower.includes('senti a perna')) {
    tags.push({ categoria: 'DOR_ARTICULAR', descricao: obs });
  }
  if (lower.includes('gripado') || lower.includes('doente') || lower.includes('virose')) {
    tags.push({ categoria: 'DOENCA', descricao: obs });
  }
  if (lower.includes('rp')) {
    tags.push({ categoria: 'RECORDE', descricao: obs });
  }
  return tags;
}

function extractLocation(obs: string): string | null {
  const pinMatch = obs.match(/📍\s*([^|]+)/);
  if (pinMatch) return pinMatch[1].trim();
  return null;
}

function extractBlocks(obs: string) {
  const blocos: { ordem: number; fase: string; descricao: string; paceAlvoSegKm: number | null }[] = [];
  const aqMatch = obs.match(/(?:AQ|Antes)\s*[:(]\s*([^)|]+)/i);
  if (aqMatch) {
    blocos.push({
      ordem: 1,
      fase: 'AQUECIMENTO',
      descricao: aqMatch[1].trim(),
      paceAlvoSegKm: parsePaceRange(aqMatch[1]).min,
    });
  }
  const deqMatch = obs.match(/(?:DEQ|DESQ|Depois)\s*[:(]\s*([^)|]+)/i);
  if (deqMatch) {
    blocos.push({
      ordem: 3,
      fase: 'DESAQUECIMENTO',
      descricao: deqMatch[1].trim(),
      paceAlvoSegKm: parsePaceRange(deqMatch[1]).min,
    });
  }
  return blocos;
}

async function main() {
  await registrarTesteECalcularZonas(prisma, {
    dataTeste: new Date('2025-09-12'),
    tipo: 'TESTE_3KM',
    distanciaKm: 3.0,
    tempoTotalSeg: 3 * (4 * 60 + 9),
    origem: 'CSV_IMPORT',
  });

  const ciclo2025 = await prisma.cicloTreinamento.create({
    data: { nome: 'Temporada 2025 (Importado)', ano: 2025, dataInicio: new Date('2025-04-23'), ativo: false },
  });
  const ciclo2026 = await prisma.cicloTreinamento.create({
    data: { nome: 'Temporada 2026 (Importado)', ano: 2026, dataInicio: new Date('2026-01-04'), ativo: true },
  });

  const csvPath = path.resolve('data/João_Vitor_Treinos_Semanais.csv');
  const content = fs.readFileSync(csvPath, 'utf-8');
  const records = parse(content, { columns: true, skip_empty_lines: true, trim: true }) as Record<string, string>[];

  let semanaAtual = 'SEMANA 1';
  let importados = 0;

  for (const row of records) {
    const colSemana = row[''] || Object.values(row)[0];
    if (colSemana && colSemana.startsWith('SEMANA')) {
      semanaAtual = colSemana.trim();
    }

    const dataStr = row['Data']?.trim();
    const tipoTreino = (row['Tipo de Treino'] ?? '').trim();
    const distanciaRaw = (row['Distância'] ?? '').trim();
    const ritmoAlvoRaw = (row['Ritmo Alvo'] ?? '').trim();
    const ritmoFeitoRaw = (row['Ritmo Feito'] ?? '').trim();
    const obs = (row['Observações'] ?? '').trim();
    const statusRaw = (row['Status'] ?? '').trim();

    if (!tipoTreino && !dataStr) continue;

    const dataTreino = dataStr ? new Date(`${dataStr}T12:00:00Z`) : null;
    const ano = dataTreino ? dataTreino.getUTCFullYear() : 2026;
    const cicloId = ano === 2025 ? ciclo2025.id : ciclo2026.id;

    const alvo = parsePaceRange(ritmoAlvoRaw);
    const feito = parsePaceRange(ritmoFeitoRaw);
    const distanciaPlanejadaKm = parseDistanceKm(distanciaRaw);
    const status = statusRaw === '✅' ? 'CONCLUIDO' : 'FALHOU';

    await prisma.sessaoCorrida.create({
      data: {
        cicloId,
        semanaLabel: semanaAtual,
        dataTreino,
        tipoTreino: tipoTreino || 'Sem Treino',
        distanciaRaw: distanciaRaw || null,
        distanciaPlanejadaKm,
        distanciaRealizadaKm: status === 'CONCLUIDO' ? distanciaPlanejadaKm : null,
        paceAlvoMinSeg: alvo.min,
        paceAlvoMaxSeg: alvo.max,
        paceFeitoSeg: feito.min,
        local: extractLocation(obs),
        observacoes: obs || null,
        status,
        blocos: { create: extractBlocks(obs) },
        tags: { create: extractTags(obs) },
      },
    });
    importados++;
  }

  console.log(`✅ Importação concluída: ${importados} sessões migradas com sucesso.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
