// Panel copy in pt-BR for Resultados (RN-56). Plain sentences under each number; the formulas
// live together in "Como calculamos" at the end of the page (round 3).

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

export const ResultsCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Resultados',
    mainTitle: 'O principal',
    charts: {
      title: 'O período em dois desenhos',
      whoAnswered: 'Quem respondeu as conversas',
      byAssistant: 'Só com o assistente',
      toYou: 'Passadas para você',
      attendance: 'Como foram os atendimentos',
      attended: 'Vieram',
      noShow: 'Faltaram',
      unmarked: 'Sem marcar',
    },
    allNumbers: 'Ver todos os números',
    back: 'Mais',
    hint: 'Como foi o atendimento no período escolhido. A conta de cada número fica em “Como calculamos”, no fim da página.',
    loadFailed: 'Não conseguimos carregar os resultados.',
    periodLabel: 'Período',
    periods: { month: 'Este mês', last_month: 'Mês passado', last_90_days: '90 dias' },
    insufficient: 'Ainda poucos dados',
    howTitle: 'Como calculamos',
    bookedNote:
      'Agendamentos podem passar as conversas: contam também os que você marcou e os de quem já conversava antes do período.',
    conversations: {
      title: 'Conversas',
      formula: 'Pessoas diferentes que conversaram com você no período.',
    },
    newContacts: {
      title: 'Contatos novos',
      formula: 'Pessoas que mandaram a primeira mensagem no período.',
    },
    firstResponse: {
      title: 'Tempo até a primeira resposta',
      formula:
        'Quanto a pessoa espera, em geral, entre a primeira mensagem e a primeira resposta: metade das conversas é respondida mais rápido que isso.',
      sample: (count: number) =>
        count === 1 ? 'Só 1 conversa até agora.' : `Só ${String(count)} conversas até agora.`,
    },
    escalation: {
      title: 'Conversas que passaram para você',
      formula:
        'De todas as conversas, quantas tiveram você: o assistente passou para você (pedido ou possível urgência), você assumiu ou respondeu, ou aprovou uma resposta dele.',
      counts: (part: number, total: number) =>
        `${String(part)} de ${String(total)} conversas passaram para você.`,
    },
    booked: {
      title: 'Agendamentos feitos',
      formula:
        'Atendimentos novos marcados no período, por você ou pelo assistente. Remarcações contam à parte.',
    },
    rescheduled: {
      title: 'Remarcações',
      formula: 'Atendimentos cancelados ou movidos que o cliente marcou de novo no período.',
    },
    cancelled: {
      title: 'Cancelamentos',
      formula: 'Atendimentos cancelados no período que não foram remarcados.',
    },
    noShow: {
      title: 'Faltas',
      formula:
        'Dos atendimentos em que você marcou se a pessoa veio, quantos tiveram falta. Os que ainda não foram marcados ficam de fora.',
      /** One sentence with the whole state: marked so far, and what is still to mark. */
      counts: (noShow: number, total: number, unmarked: number) => {
        const left =
          unmarked === 1
            ? '1 ainda sem “veio ou faltou”.'
            : `${String(unmarked)} ainda sem “veio ou faltou”.`;
        const marked = noShow === 0 ? 'Ninguém faltou' : `${String(noShow)} faltaram`;
        if (total === 0)
          return unmarked > 0 ? `Nenhum marcado ainda. ${left}` : 'Nenhum atendimento no período.';
        const base = `${marked} entre os ${String(total)} atendimentos marcados.`;
        return unmarked > 0 ? `${base} ${left}` : base;
      },
    },
    recovered: {
      title: 'Contatos retomados',
      formula: 'Pessoas que tinham parado de responder, voltaram a conversar e agendaram.',
    },
    repeatBookings: {
      title: 'Agendamentos de quem já era cliente',
      formula: 'Agendamentos feitos por pessoas que já tinham comparecido antes.',
    },
    originTitle: 'De onde vêm os contatos',
    originEmpty: 'Nenhum contato novo neste período.',
    referrals: { title: 'Indicações', formula: 'Contatos novos que chegaram por indicação.' },
    baseline: (since: string) =>
      `Esses números começam em ${since}. Para comparar com antes do assistente, anote hoje quantas faltas e quantos pacientes novos você tem por mês.`,
    baselineNoDate:
      'Esses números começam quando o assistente passou a atender. Para comparar com antes dele, anote hoje quantas faltas e quantos pacientes novos você tem por mês.',
    requestsNote: 'Pedidos de agendamento que não viraram horário marcado não são medidos.',
    sections: {
      conversations: 'Conversas e assistente',
      agenda: 'Agenda',
      clients: 'Clientes',
      money: 'Dinheiro',
    },
    lastMonth: (count: number) => `Mês passado: ${String(count)}`,
    teamTitle: 'Por profissional',
    teamLine: (booked: number, attended: number, noShow: number) =>
      `${String(booked)} marcados · ${String(attended)} vieram · ${String(noShow)} faltaram`,
  },
  [Locale.enUS]: {},
});
