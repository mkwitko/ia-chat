// Panel copy in pt-BR for "dinheiro recuperado" (research 09 #1). An estimate from the owner's
// own price list, labelled as such; never a promise of gain (RF-71).

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

const DAY_MONTH = /^\d{4}-(\d{2})-(\d{2})$/;

const plural = (count: number, one: string, many: string) =>
  `${String(count)} ${count === 1 ? one : many}`;

export const RecoveredCopy = defineMessages({
  [Locale.ptBR]: {
    homeTitle: 'Recuperado este mês',
    resultsTitle: 'Dinheiro recuperado',
    noData: 'Ainda sem dados',
    basis: (count: number) =>
      `${plural(count, 'atendimento agendado', 'atendimentos agendados')} pelo assistente e marcados como “Compareceu”.`,
    missing: (count: number, min: number) =>
      count === 0
        ? 'Aparece quando pessoas que o assistente marcou vierem ao atendimento.'
        : `Aparece a partir de ${String(min)} pessoas que o assistente marcou e vieram. Até agora: ${String(count)}.`,
    afterHours: (count: number) =>
      `${plural(count, 'deles foi agendado', 'deles foram agendados')} com o consultório fechado.`,
    vsFee: (value: string, fee: string) =>
      `Este mês o assistente trouxe ${value}. Sua mensalidade é ${fee}.`,
    howTitle: 'Como calculamos',
    how: 'Somamos o preço do serviço de cada atendimento que o assistente agendou e que você marcou como “Compareceu”. Faltas, cancelamentos e atendimentos sem presença marcada ficam de fora. É uma estimativa pela sua tabela de preços, não um valor recebido.',
    howFee:
      'A mensalidade é a do seu plano atual. Ela aparece ao lado só para você comparar; o valor acima é uma estimativa e não garante o mesmo resultado nos próximos meses.',
    howAfterHours:
      'Com o consultório fechado: o assistente fez o agendamento fora dos horários de atendimento da sua agenda.',
    weeksTitle: 'Por semana',
    week: (day: string) => `Semana de ${day.replace(DAY_MONTH, '$2/$1')}`,
    weekCount: (count: number) => plural(count, 'atendimento', 'atendimentos'),
    attributionTitle: 'De onde vieram mais atendimentos',
    attributionWaitlist: 'Vagas preenchidas pela lista de espera',
    attributionReturned: 'Clientes que voltaram depois de uma mensagem',
    attributionCount: (count: number) => plural(count, 'atendimento', 'atendimentos'),
    attributionHow:
      'Contamos à parte do dinheiro recuperado. Lista de espera: agendamentos feitos pela vaga que o cliente aceitou. Mensagem: atendimentos com presença marcada, agendados até 14 dias depois de uma mensagem de retomada, de retorno ou de recuperação ao mesmo cliente. Cada atendimento entra uma vez, e a lista de espera vem primeiro. O valor é o preço do serviço, uma estimativa pela sua tabela.',
    weeksEmpty: 'Nenhum atendimento agendado pelo assistente com presença marcada neste período.',
  },
  [Locale.enUS]: {},
});
