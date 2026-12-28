import {
  isTalkLook,
  LookAt,
  ResultPeriod,
  ResultQuestion,
  SCREEN_LINK,
  talkLook,
  type ChatList,
  type ConfigState,
  type Look,
  type Seen,
} from '@app/core';
import type { InsightAnswer, InsightQuery } from '@app/db';
import type { readResults } from '../results/results-view.ts';
import type { ApiCaller } from './caller.ts';
import { lookUp, type FreeTimes } from './visits.ts';

// H-287, H-289: what the owner asked to see. The model only picks what, whose and which period;
// the numbers come from the same routes as the Resultados screen and never go back to the model.

/** A catalog answer, worded by the panel like in Resultados. */
export interface Answered {
  period: ResultPeriod;
  answer: InsightAnswer;
}
type Summary = Pick<
  Awaited<ReturnType<typeof readResults>>,
  'conversations' | 'newContacts' | 'appointments' | 'attendance'
>;
export interface Results {
  summary: (period: ResultPeriod) => Promise<Summary>;
  answer: (query: InsightQuery, period: ResultPeriod) => Promise<Answered>;
}

export const resultsOf = (caller: ApiCaller): Results => ({
  summary: async (period) => (await caller.get(`/api/results?period=${period}`)) as Summary,
  answer: async (query, period) =>
    (await caller.get(`/api/insights/${query}?period=${period}`)) as Answered,
});

const PERIOD: Readonly<Record<ResultPeriod, string>> = {
  [ResultPeriod.month]: 'Este mês',
  [ResultPeriod.lastMonth]: 'Mês passado',
  [ResultPeriod.last90]: 'Últimos 90 dias',
};

function summaryList(period: ResultPeriod, summary: Summary): ChatList {
  const { conversations, newContacts, appointments, attendance } = summary;
  const lines: [string, number][] = [
    ['Conversas', conversations],
    ['Pessoas novas', newContacts],
    ['Horários marcados', appointments.booked],
    ['Remarcados', appointments.rescheduled],
    ['Cancelados', appointments.cancelled],
    ['Compareceram', attendance.attended],
    ['Faltaram', attendance.noShow],
    ['Já passaram sem marcar se a pessoa veio', attendance.unmarked],
  ];
  return {
    title: PERIOD[period],
    lines: lines.map(([label, count]) => `${label}: ${String(count)}`),
  };
}

export interface AllSeen extends Seen {
  answers: Answered[];
}
const NOTHING: AllSeen = { lists: [], notes: [], links: [], answers: [] };

async function seeResults({ question, period: asked }: Look, results: Results): Promise<AllSeen> {
  const period = asked ?? ResultPeriod.month;
  const links = [SCREEN_LINK.results];
  if (question === null || question === ResultQuestion.summary) {
    const list = summaryList(period, await results.summary(period));
    return { ...NOTHING, links, lists: [list] };
  }
  return { ...NOTHING, links, answers: [await results.answer(question, period)] };
}

interface LookCtx {
  state: ConfigState;
  text: string;
  free: FreeTimes;
  results: Results;
}

export async function seen(look: Look | null, ctx: LookCtx): Promise<AllSeen> {
  if (!look) return NOTHING;
  if (look.at === LookAt.results) return seeResults(look, ctx.results);
  if (isTalkLook(look.at)) return { ...NOTHING, ...talkLook(look.at, look.who, ctx) };
  return { ...NOTHING, ...(await lookUp(look, ctx)) };
}
