import type { EmailMessage } from '@app/core';
import type { WeeklyDigest } from '@app/db';
import type { Notice } from '../notify/reasons.ts';
import { digestActionLines, digestSentence } from './digest-text.ts';

// Research 09 #2: the owner's Monday report in five lines (pt-BR, RN-56). Counts and the
// service-price sum only: no patient name, no message text (RN-38). No promise of gain (RF-71).

export interface WeeklyReport {
  /** Local days, `YYYY-MM-DD`, first and last of the week reported. */
  from: string;
  to: string;
  answered: number;
  booked: number;
  attended: number;
  valueCents: number;
  /** H-56: the recovered-money line is Pro (Feature recovered_report). */
  withRecovered: boolean;
  unanswered: number;
  minSample: number;
  /** VEN-02: attended assistant bookings and their value, month to date up to the week's last day. */
  monthCount: number;
  monthValueCents: number;
  /** The plan's monthly fee; null for a courtesy account (no comparison). */
  feeCents: number | null;
  /** H-170: the business in four counts and at most two next actions. */
  digest: WeeklyDigest;
}

const CENTS_PER_REAL = 100;
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const RESULTS_PATH = '/resultados';
const TAG = 'weekly-report';
const DAY_MONTH = /^\d{4}-(\d{2})-(\d{2})$/;
const ANSWERED = ['conversa respondida', 'conversas respondidas'] as const;

const plural = (count: number, one: string, many: string) =>
  `${String(count)} ${count === 1 ? one : many}`;
const dayMonth = (day: string) => day.replace(DAY_MONTH, '$2/$1');
const money = (cents: number) => BRL.format(cents / CENTS_PER_REAL);

const WeeklyCopy = {
  subject: (report: WeeklyReport) =>
    `Sua semana no consultório (${dayMonth(report.from)} a ${dayMonth(report.to)})`,
  greeting: 'Olá! Os números da semana passada, contados do seu painel:',
  answered: (n: number) => plural(n, ...ANSWERED),
  booked: (n: number) =>
    plural(n, 'agendamento feito pelo assistente', 'agendamentos feitos pelo assistente'),
  attended: (n: number) =>
    `${plural(n, 'atendimento agendado pelo assistente', 'atendimentos agendados pelo assistente')} com "compareceu" marcado`,
  recovered: (cents: number) =>
    `Recuperado: ${money(cents)} (preço dos serviços desses atendimentos)`,
  vsFee: (value: number, fee: number) =>
    `No mês até agora o assistente trouxe ${money(value)}. Sua mensalidade é ${money(fee)}.`,
  noData: (n: number, min: number) =>
    `Recuperado: ainda sem dados suficientes (${String(n)} de ${String(min)} atendimentos)`,
  unanswered: (n: number) =>
    plural(n, 'pergunta sem resposta esperando você', 'perguntas sem resposta esperando você'),
  footer: (url: string) =>
    `Como calculamos e o detalhe por semana: ${url}\nPara não receber mais, desligue em Mais > Notificações.`,
  pushTitle: 'Sua semana no consultório',
  nextSteps: 'Próximos passos:',
} as const;

/** VEN-02: the month-to-date money against the fee; none below the sample or without a fee. */
function feeLine(report: WeeklyReport): string[] {
  const { feeCents } = report;
  if (!report.withRecovered || feeCents === null || report.monthCount < report.minSample) return [];
  return [WeeklyCopy.vsFee(report.monthValueCents, feeCents)];
}

/** The lines, in order: answered, booked, attended, recovered (Pro), fee, unanswered. */
export function weeklyLines(report: WeeklyReport): string[] {
  const enough = report.attended >= report.minSample;
  const recovered = enough
    ? WeeklyCopy.recovered(report.valueCents)
    : WeeklyCopy.noData(report.attended, report.minSample);
  return [
    WeeklyCopy.answered(report.answered),
    WeeklyCopy.booked(report.booked),
    WeeklyCopy.attended(report.attended),
    ...(report.withRecovered ? [recovered] : []),
    ...feeLine(report),
    WeeklyCopy.unanswered(report.unanswered),
  ];
}

export function weeklyEmail({
  to,
  report,
  panelUrl,
}: {
  to: string;
  report: WeeklyReport;
  panelUrl: string;
}): EmailMessage {
  const lines = weeklyLines(report).map((line) => `- ${line}`);
  const steps = digestActionLines(report.digest, panelUrl).map((line) => `- ${line}`);
  const text = [
    WeeklyCopy.greeting,
    '',
    ...lines,
    '',
    digestSentence(report.digest),
    ...(steps.length > 0 ? ['', WeeklyCopy.nextSteps, ...steps] : []),
    '',
    WeeklyCopy.footer(`${panelUrl}${RESULTS_PATH}`),
  ];
  return { to, subject: WeeklyCopy.subject(report), text: text.join('\n') };
}

export function weeklyNotice(report: WeeklyReport): Notice {
  return {
    title: WeeklyCopy.pushTitle,
    body: digestSentence(report.digest),
    url: RESULTS_PATH,
    tag: TAG,
    urgent: false,
  };
}
