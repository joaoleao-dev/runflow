export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333';

export interface ZonaItem {
  zona: string;
  descricao: string;
  pace: string;
}

export interface ZonasResponse {
  teste?: {
    id: number;
    data: string;
    tipo: string;
    distanciaKm: number;
    paceMedio: string;
  };
  zonas?: ZonaItem[];
  message?: string;
}

export interface BlocoSessao {
  id: number;
  ordem: number;
  fase: string;
  descricao: string;
}

export interface TagOcorrencia {
  id: number;
  categoria: string;
  descricao: string;
}

export interface SessaoCorrida {
  id: number;
  semanaLabel: string | null;
  dataTreino: string | null;
  tipoTreino: string;
  distanciaPlanejadaKm: number | null;
  distanciaRealizadaKm: number | null;
  paceAlvoFormatado: string | null;
  paceFeitoFormatado: string | null;
  rpe: number | null;
  local: string | null;
  observacoes: string | null;
  status: 'PLANEJADO' | 'CONCLUIDO' | 'FALHOU';
  stravaActivityId: string | null;
  blocos: BlocoSessao[];
  tags: TagOcorrencia[];
}

export interface AnalyticsResponse {
  resumo: {
    volumeTotalKm: number;
    taxaAderencia: number;
    totalConcluidas: number;
    totalFalhadas: number;
    melhorPace5k: string | null;
    totalProvas5k: number;
  };
  volumeSemanal: {
    semana: string;
    planejadoKm: number;
    realizadoKm: number;
    concluidos: number;
    total: number;
  }[];
  provas5k: {
    id: number;
    data: string;
    local: string;
    distanciaKm: number;
    paceSegKm: number;
    paceFormatado: string;
  }[];
  distribuicaoTipos: {
    tipo: string;
    sessoes: number;
    km: number;
  }[];
  contagemTags: Record<string, number>;
}

export function paceToSeconds(mmss: string): number | undefined {
  const match = mmss.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return undefined;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

export async function fetchZonasAtuais(): Promise<ZonasResponse> {
  const res = await fetch(`${API_URL}/zonas/atuais`, { cache: 'no-store' });
  return res.json();
}

export async function fetchSessoes(): Promise<SessaoCorrida[]> {
  const res = await fetch(`${API_URL}/sessoes`, { cache: 'no-store' });
  return res.json();
}

export async function fetchAnalytics(): Promise<AnalyticsResponse> {
  const res = await fetch(`${API_URL}/analytics`, { cache: 'no-store' });
  return res.json();
}
