// Panel copy in pt-BR for the spec 11 metrics 2, 4, 7, 11 and 15 on Resultados (H-62).

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { formatCents } from '@/lib/money';

const plural = (count: number, one: string, many: string) =>
  `${String(count)} ${count === 1 ? one : many}`;

export const PilotCopy = defineMessages({
  [Locale.ptBR]: {
    waiting: {
      title: 'Sem resposta agora',
      formula:
        'Conversas em que a pessoa escreveu e ninguém respondeu há mais de 2 horas, contadas agora, seja qual for o período.',
      detail: (hours: number) => `Esperando resposta há mais de ${String(hours)} h.`,
    },
    resolved: {
      title: 'Resolvidas só pelo assistente',
      formula:
        'Das conversas que o assistente respondeu no período, quantas seguiram sem você: sem passar para você, sem resposta sua e sem rascunho aprovado.',
      counts: (part: number, total: number) =>
        `${String(part)} de ${plural(total, 'conversa respondida', 'conversas respondidas')} pelo assistente.`,
    },
    conversion: {
      title: 'Contatos novos que agendaram',
      formula:
        'Dos contatos novos do período, quantos têm ao menos um atendimento marcado que não foi cancelado.',
      counts: (part: number, total: number) =>
        `${String(part)} de ${plural(total, 'contato novo', 'contatos novos')}.`,
    },
    cost: {
      title: 'Custo do assistente por conversa',
      formula:
        'O que o assistente gastou de inteligência artificial no período, em reais (dólar a R$ 5,50), dividido pelas conversas do período.',
      total: (cents: number, conversations: number) =>
        `${formatCents(cents)} no período, ${plural(conversations, 'conversa', 'conversas')}.`,
      none: 'Nenhuma conversa no período.',
    },
    stages: {
      title: 'Contatos por status',
      formula:
        'Todos os seus contatos hoje, pelo mesmo status da tela Clientes, e há quanto tempo estão nele (metade está há menos que isso).',
      days: (days: number) => (days === 0 ? 'desde hoje' : `há uns ${plural(days, 'dia', 'dias')}`),
    },
  },
  [Locale.enUS]: {},
});
