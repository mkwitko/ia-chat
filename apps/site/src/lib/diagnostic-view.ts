import {
  estimateMonthlyCents,
  PLANS,
  sessionsToPayPlan,
  type Diagnostic,
  type PlanId,
} from '@app/core';
import { formatBrl, formatCount } from './money.ts';
import { PLAN_NAMES, PLAN_ORDER } from './plans-view.ts';

// Text for the diagnostic result: counts and estimates only, never message content.

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'] as const;
const MINUTES_PER_HOUR = 60;
const DAY_FORMAT = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'UTC' });
const NO_ANSWERS = 'Nenhuma mensagem de cliente foi respondida nesses arquivos.';
const CENTS = 100;
const DIGITS = /\D/g;

export const weekdayName = (weekday: number): string => WEEKDAYS[weekday] ?? '';

export function formatMinutes(minutes: number): string {
  const total = Math.round(minutes);
  if (total < MINUTES_PER_HOUR) return `${formatCount(total)} min`;
  const rest = total % MINUTES_PER_HOUR;
  const hours = `${formatCount(Math.floor(total / MINUTES_PER_HOUR))} h`;
  return rest === 0 ? hours : `${hours} ${String(rest)} min`;
}

/** Typed digits as a BRL amount, shown masked while typing ("25000" -> "R$ 250,00"); "" when empty. */
export function maskBrl(typed: string): { text: string; cents: number } {
  const cents = Number(typed.replace(DIGITS, ''));
  return cents === 0 ? { text: '', cents: 0 } : { text: formatBrl(cents), cents };
}

export interface ResultRow {
  label: string;
  value: string;
}

export function resultRows(diagnostic: Diagnostic): ResultRow[] {
  const { medianFirstReplyMinutes: median } = diagnostic;
  return [
    {
      label: 'Período coberto',
      value: `${DAY_FORMAT.format(diagnostic.firstAt)} a ${DAY_FORMAT.format(diagnostic.lastAt)} (${formatCount(diagnostic.periodDays)} dias)`,
    },
    { label: 'Mensagens de clientes', value: formatCount(diagnostic.clientMessages) },
    { label: 'Fora do seu horário', value: formatCount(diagnostic.outsideHours) },
    {
      label: 'Mediana da primeira resposta',
      value: median === null ? NO_ANSWERS : formatMinutes(median),
    },
    {
      label: 'Pedidos de horário',
      value: `${formatCount(diagnostic.bookingRequests)}, dos quais ${formatCount(diagnostic.unansweredBookingRequests)} ficaram mais de 2 h sem resposta`,
    },
    {
      label: 'Dias mais movimentados',
      value: diagnostic.busiestWeekdays
        .map((day) => `${weekdayName(day.weekday)} (${formatCount(day.messages)})`)
        .join(', '),
    },
  ];
}

export interface MoneyInput {
  sessionCents: number;
  conversionOneIn: number;
}

export interface Money {
  monthlyCents: number;
  formula: string;
  plans: { name: string; price: string; sentence: string }[];
}

const planSentence = (plan: PlanId, sessionCents: number): string => {
  const sessions = sessionsToPayPlan(plan, sessionCents);
  if (sessions === 0) return '';
  return sessions === 1
    ? `1 sessão paga o ${PLAN_NAMES[plan]}`
    : `${formatCount(sessions)} sessões pagam o ${PLAN_NAMES[plan]}`;
};

export function moneyEstimate(diagnostic: Diagnostic, input: MoneyInput): Money {
  const unansweredPerMonth = diagnostic.unansweredBookingPerMonth;
  const monthlyCents = estimateMonthlyCents({ ...input, unansweredPerMonth });
  const perMonth = Math.round(unansweredPerMonth * CENTS) / CENTS;
  const formula = `${formatBrl(input.sessionCents)} × ${formatCount(perMonth)} pedidos sem resposta por mês × 1 em ${formatCount(input.conversionOneIn)}`;
  const plans = PLAN_ORDER.map((plan) => ({
    name: PLAN_NAMES[plan],
    price: formatBrl(PLANS[plan].monthlyCents),
    sentence: planSentence(plan, input.sessionCents),
  }));
  return { monthlyCents, formula, plans };
}
