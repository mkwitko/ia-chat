import { Locale, locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { formatCents } from '@/lib/money';
import type { Countdown } from './operator-time';

// Panel copy in pt-BR for the assisted access to one client (RN-35, H-168).

const SHORT_ID = 8;
const REQUEST = 'Pedir acesso';
const ENDS_IN = 'Termina em';
const STATE_LABELS: Record<string, string> = { failed: 'falhou', discarded: 'descartado' };
const shortId = (id: string) => id.slice(0, SHORT_ID);
export const MIN_REASON_LENGTH = 10;
export const MAX_REASON_LENGTH = 500;
const when = (iso: string) => new Date(iso).toLocaleString(locale);

export const AccessCopy = defineMessages({
  [Locale.ptBR]: {
    heading: (name: string) => `Acesso aos dados de ${name}`,
    intro:
      'Para ver conversas, custos e falhas do cliente é preciso um acesso com motivo e prazo. O cliente vê quem entrou e por quê.',
    active: {
      title: 'Acesso ativo',
      left: (left: Countdown) =>
        left.hours > 0
          ? `${ENDS_IN} ${String(left.hours)} h ${String(left.minutes)} min`
          : `${ENDS_IN} ${String(left.minutes)} min`,
      until: (iso: string) => `até ${when(iso)}`,
      reason: (reason: string) => `Motivo: ${reason}`,
      end: 'Encerrar acesso agora',
      ended: 'Acesso encerrado.',
      endFailed: 'Não foi possível encerrar. Tente de novo.',
    },
    none: {
      title: 'Sem acesso ativo',
      hint: 'Peça o acesso abaixo. Sem ele, nenhum dado do cliente é carregado.',
    },
    form: {
      heading: REQUEST,
      reason: 'Motivo',
      reasonHint: `Fica no histórico do cliente (mínimo de ${String(MIN_REASON_LENGTH)} letras).`,
      count: (used: number) => `${String(used)} de ${String(MAX_REASON_LENGTH)}`,
      hours: 'Por quanto tempo',
      hoursOption: (hours: number) => (hours === 1 ? '1 hora' : `${String(hours)} horas`),
      submit: REQUEST,
      granted: 'Acesso liberado até o fim do prazo.',
      failed: 'Não foi possível liberar o acesso. Confira o motivo e o prazo.',
    },
    history: {
      heading: 'Acessos recentes a este cliente',
      none: 'Nenhum acesso ainda.',
      line: (email: string | null, reason: string, from: string) =>
        `${when(from)} · ${email ?? 'Operador'} · ${reason}`,
      endedAt: (iso: string) => `Encerrado em ${when(iso)}`,
      expiredAt: (iso: string) => `Prazo acabou em ${when(iso)}`,
      running: 'Em andamento',
    },
    detail: {
      costs: 'Custo por conversa neste mês',
      issues: 'Conversas com falha ou descarte',
      handoffs: 'Transferidas pelo assistente',
      none: 'Nada neste mês.',
      review: 'Revisão diária do juiz, últimos 14 dias (registro interno, o cliente não vê)',
      reviewDay: (day: string, passed: number, reviewed: number) =>
        `${day}: ${String(passed)} de ${String(reviewed)} sem erro`,
      reviewFailed: 'Reprovadas no último dia avaliado',
      reviewFailLine: (id: string, kinds: string[]) => `${shortId(id)}: ${kinds.join(', ')}`,
      expired: 'Sem acesso ativo. Peça de novo.',
      costLine: (id: string, cents: number) => `${shortId(id)}: ${formatCents(cents)}`,
      issueLine: (id: string, state: string, turns: number) =>
        `${shortId(id)}: ${STATE_LABELS[state] ?? state} (${String(turns)})`,
      handoffLine: (id: string, reason: string | null) => `${shortId(id)}: ${reason ?? '-'}`,
    },
  },
  [Locale.enUS]: {},
});
