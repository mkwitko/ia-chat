import { dateFormat, Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { OriginLabel } from '../customers/customers-labels';
import { JourneyStageLabel } from '../inbox/journey-hint';
import { InsightQuery, type InsightRow } from './insights-api';

// JOR-06 (H-133): every sentence of an answer is written here from the API's counts. The model
// never writes a word the professional reads.

const plural = (count: number, one: string, many: string) =>
  `${String(count)} ${count === 1 ? one : many}`;

const ROWS_NOTE: Readonly<Partial<Record<InsightQuery, string>>> = defineMessages({
  [Locale.ptBR]: {
    [InsightQuery.leadsByService]: 'Quantos agendaram, de quem se interessou.',
    [InsightQuery.conversionByStage]: 'De quem escreveu no período.',
  },
  [Locale.enUS]: {},
});

export const InsightCopy = defineMessages({
  [Locale.ptBR]: {
    link: 'Perguntar sobre o consultório',
    title: 'Perguntar',
    hint: 'Respostas contadas no seu cadastro, nas conversas e na agenda. Nada é estimado.',
    back: 'Resultados',
    askLabel: 'Escreva sua pergunta',
    askHint:
      'Por exemplo: "quem perguntou o preço e não marcou?" ou "qual dia tem mais atendimento?"',
    askPlaceholder: 'O que você quer saber?',
    ask: 'Perguntar',
    again: 'Fazer outra pergunta',
    orPick: 'Ou toque numa pergunta',
    notUnderstood: 'Ainda não sei responder essa. Toque numa das perguntas abaixo.',
    failed: 'Não deu para perguntar agora. Tente de novo ou toque numa pergunta.',
    loadFailed: 'Não deu para carregar a resposta.',
    fewData: 'Ainda poucos dados para mostrar em porcentagem.',
    people: 'Quem são',
    /** What "N de M" means, where it is not obvious from the line. */
    rowsNote: ROWS_NOTE,
    noName: 'Sem nome',
    question: {
      [InsightQuery.awaitingReply]: 'Quem está esperando resposta?',
      [InsightQuery.priceNoBooking]: 'Quem perguntou o preço e não agendou?',
      [InsightQuery.emptySlotsNextWeek]: 'Quais horários estão livres na próxima semana?',
      [InsightQuery.bookingsBySource]: 'Quem marcou os agendamentos?',
      [InsightQuery.abandonmentByStage]: 'Em que ponto as pessoas param de conversar?',
      [InsightQuery.unansweredQuestions]: 'O que o assistente não soube responder?',
      [InsightQuery.occupancyByDayPeriod]: 'Quais dias e horários têm mais atendimento?',
      [InsightQuery.leadsByService]: 'Quais serviços atraem mais interessados?',
      [InsightQuery.conversionByStage]: 'Quantos que escreveram chegaram a agendar?',
    } satisfies Record<InsightQuery, string>,
    headline: {
      [InsightQuery.awaitingReply]: (n: number) =>
        n === 0
          ? 'Ninguém esperando há mais de 2 horas.'
          : `${plural(n, 'pessoa espera', 'pessoas esperam')} resposta há mais de 2 horas.`,
      [InsightQuery.priceNoBooking]: (n: number) =>
        n === 0
          ? 'Todo mundo que perguntou o preço agendou.'
          : `${plural(n, 'pessoa perguntou', 'pessoas perguntaram')} o preço e não agendou.`,
      [InsightQuery.emptySlotsNextWeek]: (n: number) =>
        n === 0
          ? 'Nenhum horário livre nos próximos 7 dias.'
          : `${plural(n, 'horário livre', 'horários livres')} nos próximos 7 dias.`,
      [InsightQuery.bookingsBySource]: (n: number) =>
        `${plural(n, 'agendamento feito', 'agendamentos feitos')} no período.`,
      [InsightQuery.abandonmentByStage]: (n: number) =>
        n === 0
          ? 'Ninguém parou no meio da conversa.'
          : `${plural(n, 'conversa parou', 'conversas pararam')} antes de agendar.`,
      [InsightQuery.unansweredQuestions]: (n: number) =>
        `${plural(n, 'pergunta ficou', 'perguntas ficaram')} sem resposta do assistente.`,
      [InsightQuery.occupancyByDayPeriod]: (n: number) =>
        `${plural(n, 'atendimento', 'atendimentos')} no período.`,
      [InsightQuery.leadsByService]: (n: number) =>
        `${plural(n, 'pessoa se interessou', 'pessoas se interessaram')} por algum serviço.`,
      [InsightQuery.conversionByStage]: (n: number) =>
        `${plural(n, 'pessoa escreveu', 'pessoas escreveram')} no período.`,
    } satisfies Record<InsightQuery, (n: number) => string>,
    /** "3 de 8 (38%)"; without enough cases, only the counts. */
    share: ({ count, of, percent }: InsightRow) => {
      if (of === null) return String(count);
      const counts = `${String(count)} de ${String(of)}`;
      return percent === null ? counts : `${counts} (${String(percent)}%)`;
    },
    keys: {
      wrote: 'Escreveram',
      slots_offered: 'Viram os horários',
      booked: 'Agendaram',
      attended: 'Vieram',
      not_booked: 'Não agendaram',
      pending: 'Ainda sem resposta',
      answered: 'Já respondidas',
      ai: 'Pelo assistente',
      human: 'Por você ou pela equipe',
      link: 'Pelo link de agendamento',
      morning: 'manhã',
      afternoon: 'tarde',
      evening: 'noite',
    },
    weekdays: ['', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'],
    /** The two splits of "Quem marcou" get their own little heading. */
    groups: { creator: 'Quem marcou', origin: 'De onde veio o contato' },
  },
  [Locale.enUS]: {},
});

const KEY_LABEL: Readonly<Record<string, string>> = InsightCopy.keys;
const WEEKDAY: readonly string[] = InsightCopy.weekdays;
const DAY_FORMAT = dateFormat({
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  timeZone: 'UTC',
});
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const GROUP_ORIGIN = 'origin';

const lookup = (labels: Readonly<Record<string, string>>, key: string) => labels[key] ?? key;

/** The words for one line of an answer. */
export function rowLabel(queryId: InsightQuery, row: InsightRow): string {
  if (row.label) return row.label;
  if (queryId === InsightQuery.abandonmentByStage) return lookup(JourneyStageLabel, row.key);
  if (queryId === InsightQuery.occupancyByDayPeriod)
    return `${WEEKDAY[Number(row.group)] ?? row.group} de ${lookup(KEY_LABEL, row.key)}`;
  if (row.group === GROUP_ORIGIN) return lookup(OriginLabel, row.key);
  if (ISO_DAY.test(row.key)) return DAY_FORMAT.format(new Date(`${row.key}T12:00:00Z`));
  return lookup(KEY_LABEL, row.key);
}

/** The two splits of "Quem marcou" get their own little heading. */
export const GroupHeading: Readonly<Record<string, string>> = InsightCopy.groups;
