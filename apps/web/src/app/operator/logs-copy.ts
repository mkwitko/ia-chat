import { Locale, locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import type { LogEntry } from './logs-api';

// Copy of the operator's records screen (H-168), pt-BR.

export const TYPE_LABELS: Record<string, string> = {
  'operator.access_granted': 'Acesso liberado',
  'operator.access_ended': 'Acesso encerrado',
  'operator.tenant_read': 'Leitura de dados do cliente',
  'operator.quality_review': 'Avaliação semanal ligada ou desligada',
  'operator.courtesy': 'Plano liberado',
  dead_letter: 'Tarefa esgotou as tentativas',
  delivery_failure: 'Falha na entrega de mensagem',
  webhook_error: 'Erro no webhook do WhatsApp',
  turn_aborted: 'Resposta demorou mais de 45 s',
  queue_error: 'Erro na fila',
  job_failed: 'Rotina falhou',
  channel_disconnected: 'WhatsApp por QR code desconectado',
  channel_mass_failure: 'Muitos WhatsApp por QR code caíram juntos: avisar na página de status',
};

const DETAIL_LABELS: Record<string, string> = {
  reason: 'motivo',
  expiresAt: 'prazo',
  plan: 'plano',
  months: 'meses',
  endsAt: 'vale até',
  setupFee: 'implantação',
  enabled: 'ligada',
  resource: 'dado',
  code: 'código',
  queue: 'fila',
  conversationId: 'conversa',
  turnId: 'resposta',
  jobId: 'tarefa',
  grantedAt: 'acesso de',
};
const DATE_KEYS = new Set(['expiresAt', 'endsAt', 'grantedAt']);
const NO_CLIENT = 'Sem cliente';
const YES = 'sim';
const NO = 'não';
const SHORT_ID = 8;
const ID_KEYS = new Set(['conversationId', 'turnId', 'jobId']);

function detailValue(key: string, value: unknown): string {
  // eslint-disable-next-line no-restricted-syntax -- typeof needs its literal to narrow
  if (typeof value === 'boolean') return value ? YES : NO;
  const text = String(value);
  if (DATE_KEYS.has(key)) return new Date(text).toLocaleString(locale);
  return ID_KEYS.has(key) ? text.slice(0, SHORT_ID) : text;
}

export const LogsCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Registros',
    back: 'Operador',
    intro:
      'O que a equipe fez nos clientes e o que a plataforma sinalizou. Só códigos, identificadores e os motivos escritos pela equipe, nunca o conteúdo das conversas.',
    filters: {
      heading: 'Filtros',
      client: 'Cliente',
      allClients: 'Todos os clientes',
      type: 'Tipo de ação',
      allTypes: 'Todos os tipos',
      from: 'De',
      to: 'Até',
      clear: 'Limpar filtros',
    },
    empty: 'Nenhum registro com esses filtros.',
    failed: 'Não foi possível carregar os registros.',
    typeLabel: (type: string) => TYPE_LABELS[type] ?? type,
    meta: (entry: LogEntry) =>
      [new Date(entry.at).toLocaleString(locale), entry.tenantName ?? NO_CLIENT, entry.actorEmail]
        .filter(Boolean)
        .join(' · '),
    details: (entry: LogEntry) =>
      Object.entries(entry.details)
        .map(([key, value]) => `${DETAIL_LABELS[key] ?? key}: ${detailValue(key, value)}`)
        .join(' · '),
    pager: {
      previous: 'Anteriores',
      next: 'Mais antigos',
      page: (page: number) => `Página ${String(page)}`,
    },
  },
  [Locale.enUS]: {},
});
