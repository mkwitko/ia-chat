import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { formatCents } from '@/lib/money';

// Panel copy in pt-BR for the platform operator (E-27).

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
      'WhatsApp',
      'Conversas',
      'Receita',
      'Custo de IA',
      'Margem',
      'Problemas',
      'Avaliação diária',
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
    reviewOn: 'Ligada',
    reviewOff: 'Desligada',
    reviewHint: (name: string, on: boolean) =>
      `${on ? 'Desligar' : 'Ligar'} a avaliação diária das respostas de ${name} (até 15 conversas e 2.500 Neurons por dia)`,
    connected: 'Conectado',
    notConnected: 'Sem conexão',
    request: 'Abrir cliente',
    select: 'Escolher',
    selected: 'Cliente escolhido',
    usageLine: (used: number, franchise: number) => `${String(used)} de ${String(franchise)}`,
    problemsLine: (failed: number, discarded: number, handoffs: number) =>
      `${String(failed)} falhas, ${String(discarded)} descartes, ${String(handoffs)} transferências`,
    money: formatCents,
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
    ownerNotice: {
      heading: 'Acessos da equipe da plataforma',
      line: (email: string | null, reason: string, until: string) =>
        `${email ?? 'Operador'} pediu acesso (${reason}) até ${until}.`,
    },
  },
  [Locale.enUS]: {},
});
