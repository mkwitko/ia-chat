import { Locale, locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { formatCents } from '@/lib/money';

// Panel copy in pt-BR for the platform operator (E-27).

const FACT = {
  channel: 'WhatsApp',
  conversations: 'Conversas (7 dias)',
  human: 'Com humano agora',
  handoffs: 'Transferências (7 dias)',
  diagnosis: 'Diagnóstico',
  calendar: 'Google Agenda',
  payment: 'Pagamentos',
  setup: 'Pendências',
  failed: 'Falhas em 24 h',
  cost: 'Custo de IA no mês',
} as const;
const NONE = 'none';
const CHANNEL_LABELS: Record<string, string> = {
  [NONE]: 'Sem WhatsApp',
  pending: 'Pendente',
  connected: 'Conectado',
  disconnected: 'Desconectado',
  restricted: 'Restrito',
  removed: 'Removido',
};
const PAYMENT_LABELS: Record<string, string> = {
  [NONE]: 'Sem conta',
  awaiting_documents: 'Aguardando documentos',
  in_review: 'Em análise',
  approved: 'Aprovada',
  rejected: 'Rejeitada',
};
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const PERCENT = 100;
const SHORT_ID = 8;
const STATE_LABELS: Record<string, string> = { failed: 'falhou', discarded: 'descartado' };
/** 2027-01-10 as 10/01. */
const shortDay = (day: string) => day.split('-').slice(1).toReversed().join('/');
const score = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 1 });
const shortId = (id: string) => id.slice(0, SHORT_ID);

const daysLeft = (days: number) => (days === 1 ? 'falta 1 dia' : `faltam ${String(days)} dias`);

export const OperatorCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Operador',
    panelName: 'Painel do operador',
    navClients: 'Clientes',
    navLogs: 'Registros',
    empty: 'Nenhum cliente ainda.',
    columns: [
      'Cliente',
      'Plano',
      FACT.channel,
      FACT.conversations,
      FACT.human,
      FACT.handoffs,
      FACT.diagnosis,
      FACT.calendar,
      FACT.payment,
      FACT.setup,
      'Última atividade',
      'Custo de IA',
      'Ações',
    ],
    logsLink: 'Ver registros',
    logsLinkHint: 'Ações da equipe, acessos e erros da plataforma, com filtros.',
    copy: 'Copiar e-mail',
    copied: 'E-mail copiado.',
    copyFailed: 'Não foi possível copiar. Selecione o e-mail e copie.',
    noEmail: 'Sem e-mail',
    members: (count: number) => `${String(count)} pessoas na conta`,
    planUntil: (date: string) => `até ${date}`,
    planNoEnd: 'sem data de término',
    planEnded: 'Plano terminou',
    notices: {
      heading: 'Planos perto do fim',
      hint: 'Planos liberados à mão que terminam em até 7 dias. No fim, a conta volta ao estado sem plano, sem cobrança.',
      line: (name: string, date: string, days: number) =>
        `${name}: termina em ${date} (${daysLeft(days)})`,
    },
    reviewLabel: 'Avaliação diária',
    reviewOn: 'Ligada',
    reviewOff: 'Desligada',
    reviewHint: (name: string, on: boolean) =>
      `${on ? 'Desligar' : 'Ligar'} a avaliação diária das respostas de ${name} (até 15 conversas e 2.500 Neurons por dia)`,
    connected: 'Conectado',
    notConnected: 'Sem conexão',
    request: 'Detalhes',
    openPanel: 'Abrir painel',
    opening: 'Abrindo...',
    select: 'Escolher',
    selected: 'Cliente escolhido',
    usageLine: (used: number, franchise: number) => `${String(used)} de ${String(franchise)}`,
    problemsLine: (failed: number, discarded: number, handoffs: number) =>
      `${String(failed)} falhas, ${String(discarded)} descartes, ${String(handoffs)} transferências`,
    money: formatCents,
    fact: FACT,
    summary: {
      clients: 'Clientes',
      active: 'Ativos',
      disconnected: 'WhatsApp desconectado',
      human: 'Conversas com humano',
      failed: FACT.failed,
      cost: FACT.cost,
    },
    channel: (status: string | null) => CHANNEL_LABELS[status ?? NONE] ?? '',
    payment: (status: string | null) => PAYMENT_LABELS[status ?? NONE] ?? '',
    lastInbound: (age: string) => `Mensagem recebida ${age}`,
    never: 'nunca',
    ago: (minutes: number) => {
      if (minutes < MINUTES_PER_HOUR) return `há ${String(minutes)} min`;
      const hours = Math.floor(minutes / MINUTES_PER_HOUR);
      if (hours < HOURS_PER_DAY) return `há ${String(hours)} h`;
      return `há ${String(Math.floor(hours / HOURS_PER_DAY))} dias`;
    },
    humanLine: (total: number, all: number) =>
      all === 0
        ? '0'
        : `${String(total)} de ${String(all)} (${String(Math.round((total / all) * PERCENT))}%)`,
    humanReasons: (echo: number, handoff: number) =>
      `${String(echo)} pelo celular, ${String(handoff)} pela IA`,
    diagnosis: (count: number) => (count === 0 ? 'Sem alertas' : `${String(count)} alertas`),
    calendar: (on: boolean) => (on ? 'Conectada' : 'Não conectada'),
    setup: (count: number) => (count === 0 ? 'Completo' : `${String(count)} pendências`),
    scores: {
      heading: 'Nota das conversas',
      none: 'Ainda não há notas. Elas saem toda manhã, sobre as conversas do dia anterior.',
      day: (day: string, average: number, conversations: number) =>
        `Em ${shortDay(day)}: média ${score(average)} em ${String(conversations)} ${conversations === 1 ? 'conversa' : 'conversas'}. Abaixo, as piores dos últimos 14 dias.`,
      score: (value: number) => `Nota ${score(value)}`,
      date: (day: string) => shortDay(day),
      open: 'Abrir conversa',
      problems: {
        ignored: 'pergunta sem resposta',
        repeated: 'resposta repetida',
        misunderstood: 'entendeu errado',
        upset: 'cliente insatisfeito',
      },
    },
    detail: {
      heading: 'Dados de depuração',
      costs: 'Custo por conversa neste mês',
      issues: 'Conversas com falha ou descarte',
      handoffs: 'Transferidas pelo assistente',
      none: 'Nada neste mês.',
      review: 'Revisão diária do juiz, últimos 14 dias (registro interno, o cliente não vê)',
      reviewDay: (day: string, passed: number, reviewed: number) =>
        `${day}: ${String(passed)} de ${String(reviewed)} sem erro`,
      reviewFailed: 'Reprovadas no último dia avaliado',
      reviewFailLine: (id: string, kinds: string[]) => `${shortId(id)}: ${kinds.join(', ')}`,
      costLine: (id: string, cents: number) => `${shortId(id)}: ${formatCents(cents)}`,
      issueLine: (id: string, state: string, turns: number) =>
        `${shortId(id)}: ${STATE_LABELS[state] ?? state} (${String(turns)})`,
      handoffLine: (id: string, reason: string | null) => `${shortId(id)}: ${reason ?? '-'}`,
    },
    courtesy: {
      heading: (name: string) => `Plano e implantação de ${name}`,
      hint: 'Para abonar ou para quem pagou por fora. A conta fica ativa, sem cobrança nem fatura.',
      plan: 'Plano',
      fee: 'Implantação',
      waived: 'Abonada (não cobrar)',
      paid: 'Recebida por fora',
      months: 'Por quanto tempo o plano vale',
      monthsOption: (months: number) => (months === 1 ? '1 mês' : `${String(months)} meses`),
      daysOption: (days: number) => `${String(days)} dias grátis`,
      daysCustom: 'Outro prazo, em dias',
      daysCustomLabel: 'Número de dias (1 a 365)',
      monthsCustom: 'Outro prazo, em meses',
      monthsCustomLabel: 'Número de meses (1 a 36)',
      endsOn: (date: string) =>
        `O plano vale até ${date}. Depois a conta volta ao estado sem plano, sem cobrança.`,
      submit: 'Liberar conta',
      done: 'Conta liberada.',
      failed: 'Não foi possível liberar. Se o cliente já tem assinatura, mude pelo Asaas.',
    },
    meta: {
      heading: 'Gasto dos clientes na Meta no mês',
      hint: 'Gasto dos clientes na Meta, somado, para apoio. Cada cliente paga a Meta no próprio cartão; o valor é estimativa. Só contagens, nunca o conteúdo das conversas.',
      service: (used: number, over: number) =>
        `Respostas de atendimento: ${String(used)} (${String(over)} acima da cota grátis)`,
      templates: (utility: number, marketing: number) =>
        `Com custo: ${String(utility)} lembretes e confirmações, ${String(marketing)} de divulgação`,
      total: (cents: number) => `Gasto estimado dos clientes: ${formatCents(cents)}`,
      topHeading: 'Clientes com maior custo',
      none: 'Nenhum custo neste mês.',
      topLine: (name: string, cents: number, used: number) =>
        `${name}: ${formatCents(cents)} (${String(used)} respostas)`,
    },
    funnel: {
      heading: 'Funil do cadastro',
      signups: (total: number) => `${String(total)} cadastros`,
      line: (count: number, total: number) => `${String(count)} de ${String(total)}`,
      goal: 'Meta inicial: metade de quem chega ao simulador ativa o assistente.',
    },
  },
  [Locale.enUS]: {},
});
