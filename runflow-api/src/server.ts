import Fastify from 'fastify';
import cors from '@fastify/cors';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { formatPace } from './lib/pace.js';
import { registrarTesteECalcularZonas } from './services/zones.service.js';
import { gerarSemanaTreino } from './services/generator.service.js';
import { processarAtividadeStrava, trocarCodigoPorToken } from './services/strava.service.js';
import { obterAnalytics } from './services/analytics.service.js';

const app = Fastify({ logger: true });
const prisma = new PrismaClient();

await app.register(cors, {
  origin: ['http://localhost:3000'],
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
});

// 1. Consultar zonas atuais baseadas no teste mais recente
app.get('/zonas/atuais', async () => {
  const ultimoTeste = await prisma.testeReferencia.findFirst({
    orderBy: { dataTeste: 'desc' },
    include: { zonas: true },
  });

  if (!ultimoTeste) return { message: 'Nenhum teste registrado.' };

  return {
    teste: {
      id: ultimoTeste.id,
      data: ultimoTeste.dataTeste,
      tipo: ultimoTeste.tipo,
      distanciaKm: ultimoTeste.distanciaKm,
      paceMedio: formatPace(ultimoTeste.paceMedioSegKm),
    },
    zonas: ultimoTeste.zonas.map((z) => ({
      zona: z.zona,
      descricao: z.descricao,
      pace:
        z.paceMinSegKm === z.paceMaxSegKm
          ? formatPace(z.paceMinSegKm)
          : `${formatPace(z.paceMinSegKm)} ~ ${formatPace(z.paceMaxSegKm)}`,
    })),
  };
});

// 2. Cadastrar novo teste e recalcular zonas
app.post('/testes', async (request, reply) => {
  const schema = z.object({
    dataTeste: z.string(),
    tipo: z.enum(['TESTE_3KM', 'TESTE_12MIN', 'PROVA_5KM']),
    distanciaKm: z.number().positive(),
    tempoTotalSeg: z.number().int().positive(),
  });

  const body = schema.parse(request.body);
  const resultado = await registrarTesteECalcularZonas(prisma, {
    ...body,
    dataTeste: new Date(`${body.dataTeste}T12:00:00Z`),
  });

  return reply.code(201).send(resultado);
});

// 3. Listar histórico de treinos e alertas
app.get('/sessoes', async (request) => {
  const query = request.query as { status?: string; tipo?: string };
  const sessoes = await prisma.sessaoCorrida.findMany({
    where: {
      ...(query.status ? { status: query.status } : {}),
      ...(query.tipo ? { tipoTreino: query.tipo } : {}),
    },
    include: { blocos: true, tags: true },
    orderBy: { dataTreino: 'desc' },
    take: 30,
  });

  return sessoes.map((s) => ({
    ...s,
    stravaActivityId: s.stravaActivityId ? s.stravaActivityId.toString() : null,
    paceAlvoFormatado: s.paceAlvoMinSeg ? formatPace(s.paceAlvoMinSeg) : null,
    paceFeitoFormatado: s.paceFeitoSeg ? formatPace(s.paceFeitoSeg) : null,
  }));
});

// 4. Gerar grade semanal automaticamente
app.post('/semanas/gerar', async (request, reply) => {
  const schema = z.object({
    semanaLabel: z.string().min(1),
    diasDisponiveis: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).min(1),
    diasPernaAcademia: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
    volumeAlvoManualKm: z.number().positive().optional(),
    incluirTeste3km: z.boolean().optional(),
  });

  const body = schema.parse(request.body);
  const semanaGerada = await gerarSemanaTreino(prisma, body);
  return reply.code(201).send(semanaGerada);
});

// 5. Registrar treino de academia
app.post('/academia', async (request, reply) => {
  const schema = z.object({
    dataTreino: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    grupamento: z.enum(['INFERIORES', 'SUPERIORES', 'FULL_BODY']),
    intensidade: z.enum(['LEVE', 'MODERADA', 'ALTA']).default('MODERADA'),
  });

  const body = schema.parse(request.body);
  const registro = await prisma.sessaoAcademia.create({
    data: {
      dataTreino: new Date(`${body.dataTreino}T12:00:00Z`),
      grupamento: body.grupamento,
      intensidade: body.intensidade,
    },
  });
  return reply.code(201).send(registro);
});

// 6. Check-in pós-treino
app.patch('/sessoes/:id/concluir', async (request, reply) => {
  const paramsSchema = z.object({ id: z.coerce.number().int().positive() });
  const bodySchema = z.object({
    status: z.enum(['CONCLUIDO', 'FALHOU']),
    distanciaRealizadaKm: z.number().nonnegative().optional(),
    paceFeitoSeg: z.number().int().positive().optional(),
    rpe: z.number().int().min(1).max(10).optional(),
    observacoes: z.string().optional(),
    tagAlerta: z
      .object({
        categoria: z.enum(['CANELITE', 'DOR_ARTICULAR', 'DOENCA', 'RECORDE']),
        descricao: z.string(),
      })
      .optional(),
  });

  const { id } = paramsSchema.parse(request.params);
  const body = bodySchema.parse(request.body);

  const atualizada = await prisma.sessaoCorrida.update({
    where: { id },
    data: {
      status: body.status,
      distanciaRealizadaKm: body.distanciaRealizadaKm,
      paceFeitoSeg: body.paceFeitoSeg,
      rpe: body.rpe,
      ...(body.observacoes ? { observacoes: body.observacoes } : {}),
      ...(body.tagAlerta
        ? {
            tags: {
              create: {
                categoria: body.tagAlerta.categoria,
                descricao: body.tagAlerta.descricao,
              },
            },
          }
        : {}),
    },
    include: { tags: true },
  });

  return reply.send({
    ...atualizada,
    stravaActivityId: atualizada.stravaActivityId ? atualizada.stravaActivityId.toString() : null,
  });
});

// 7. Iniciar autorização OAuth2 com o Strava
app.get('/auth/strava', async (_request, reply) => {
  const params = new URLSearchParams({
    client_id: process.env.STRAVA_CLIENT_ID ?? '',
    redirect_uri: `${process.env.PUBLIC_BASE_URL}/auth/strava/callback`,
    response_type: 'code',
    approval_prompt: 'auto',
    scope: 'read,activity:read_all',
  });

  return reply.redirect(`https://www.strava.com/oauth/authorize?${params.toString()}`);
});

// 8. Callback OAuth2
app.get('/auth/strava/callback', async (request, reply) => {
  const { code } = request.query as { code?: string };
  if (!code) return reply.code(400).send({ error: 'Código OAuth ausente.' });

  const auth = await trocarCodigoPorToken(prisma, code);
  return reply.send({
    message: 'Conta Strava conectada com sucesso!',
    athleteId: auth.athleteId.toString(),
  });
});

// 9. Handshake GET Webhook Strava
app.get('/webhooks/strava', async (request, reply) => {
  const query = request.query as Record<string, string>;
  const mode = query['hub.mode'];
  const token = query['hub.verify_token'];
  const challenge = query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.STRAVA_VERIFY_TOKEN) {
    return reply.code(200).send({ 'hub.challenge': challenge });
  }

  return reply.code(403).send({ error: 'Verify token inválido.' });
});

// 10. Receptor POST Webhook Strava
app.post('/webhooks/strava', async (request, reply) => {
  const event = request.body as {
    object_type?: string;
    aspect_type?: string;
    object_id?: number;
    owner_id?: number;
  };

  if (event.object_type === 'activity' && event.aspect_type === 'create' && event.object_id && event.owner_id) {
    const athleteId = BigInt(event.owner_id);
    const activityId = BigInt(event.object_id);

    setImmediate(() => {
      processarAtividadeStrava(prisma, athleteId, activityId).catch((err) => {
        app.log.error({ err, activityId: activityId.toString() }, 'Falha ao processar atividade do Strava');
      });
    });
  }

  return reply.code(200).send({ received: true });
});

// 11. Dados consolidados Analytics
app.get('/analytics', async () => {
  return obterAnalytics(prisma);
});

const port = Number(process.env.PORT ?? 3333);
app.listen({ port, host: '0.0.0.0' });
