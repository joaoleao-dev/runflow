import { PrismaClient } from '@prisma/client';
import { formatPace } from '../lib/pace.js';

const STRAVA_API = 'https://www.strava.com/api/v3';

export async function trocarCodigoPorToken(prisma: PrismaClient, code: string) {
  const res = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: process.env.STRAVA_CLIENT_ID,
      client_secret: process.env.STRAVA_CLIENT_SECRET,
      code,
      grant_type: 'authorization_code',
    }),
  });

  if (!res.ok) throw new Error(`Erro OAuth Strava: ${await res.text()}`);
  const data = await res.json();

  return prisma.stravaAuth.upsert({
    where: { athleteId: BigInt(data.athlete.id) },
    update: {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: data.expires_at,
    },
    create: {
      athleteId: BigInt(data.athlete.id),
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: data.expires_at,
    },
  });
}

async function getValidAccessToken(prisma: PrismaClient, athleteId: bigint): Promise<string> {
  const auth = await prisma.stravaAuth.findUnique({ where: { athleteId } });
  if (!auth) throw new Error(`Atleta ${athleteId} não autenticado.`);

  const agoraSeg = Math.floor(Date.now() / 1000);
  if (auth.expiresAt > agoraSeg + 300) {
    return auth.accessToken;
  }

  const res = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: process.env.STRAVA_CLIENT_ID,
      client_secret: process.env.STRAVA_CLIENT_SECRET,
      grant_type: 'refresh_token',
      refresh_token: auth.refreshToken,
    }),
  });

  if (!res.ok) throw new Error(`Falha ao renovar token Strava: ${await res.text()}`);
  const data = await res.json();

  await prisma.stravaAuth.update({
    where: { athleteId },
    data: {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: data.expires_at,
    },
  });

  return data.access_token;
}

export async function processarAtividadeStrava(
  prisma: PrismaClient,
  athleteId: bigint,
  activityId: bigint
) {
  const jaImportada = await prisma.sessaoCorrida.findUnique({
    where: { stravaActivityId: activityId },
  });
  if (jaImportada) return;

  const token = await getValidAccessToken(prisma, athleteId);
  const res = await fetch(`${STRAVA_API}/activities/${activityId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) throw new Error(`Erro ao buscar atividade ${activityId}: ${res.status}`);
  const activity = await res.json();

  if (activity.type !== 'Run' && activity.sport_type !== 'Run') return;

  const distanciaKm = Math.round((activity.distance / 1000) * 100) / 100;
  if (distanciaKm <= 0) return;

  const paceFeitoSeg = Math.round(activity.moving_time / distanciaKm);
  const dataLocalStr = (activity.start_date_local as string).slice(0, 10);
  const dataTreinoUtc = new Date(`${dataLocalStr}T12:00:00Z`);

  const sessaoPlanejada = await prisma.sessaoCorrida.findFirst({
    where: {
      dataTreino: dataTreinoUtc,
      status: 'PLANEJADO',
    },
    orderBy: { id: 'asc' },
  });

  const notaStrava = `[Strava: "${activity.name}" | ${distanciaKm} km @ ${formatPace(paceFeitoSeg)} | Elev: +${Math.round(activity.total_elevation_gain ?? 0)}m]`;

  if (sessaoPlanejada) {
    await prisma.sessaoCorrida.update({
      where: { id: sessaoPlanejada.id },
      data: {
        status: 'CONCLUIDO',
        distanciaRealizadaKm: distanciaKm,
        paceFeitoSeg,
        stravaActivityId: activityId,
        observacoes: sessaoPlanejada.observacoes
          ? `${sessaoPlanejada.observacoes} | ${notaStrava}`
          : notaStrava,
      },
    });
  } else {
    const cicloAtivo = await prisma.cicloTreinamento.findFirst({ where: { ativo: true } });
    await prisma.sessaoCorrida.create({
      data: {
        cicloId: cicloAtivo?.id ?? null,
        semanaLabel: 'EXTRA',
        dataTreino: dataTreinoUtc,
        tipoTreino: activity.workout_type === 1 ? 'Prova' : 'Rodagem',
        distanciaRaw: `${distanciaKm} km`,
        distanciaPlanejadaKm: distanciaKm,
        distanciaRealizadaKm: distanciaKm,
        paceFeitoSeg,
        observacoes: notaStrava,
        status: 'CONCLUIDO',
        stravaActivityId: activityId,
      },
    });
  }
}
