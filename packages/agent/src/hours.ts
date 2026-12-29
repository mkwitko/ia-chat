// The opening hours and cancellation rule the assistant may state (spec 04, profile block),
// written from the availability rules so the model never guesses them.

import { localParts, OutsideHours } from '@app/core';

export interface HoursRule {
  weekday: number; // 0 = Sunday, as in @app/core availableSlots
  startTime: Date; // time of day, stored as 1970-01-01 UTC
  endTime: Date;
}

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
// Monday first: how people in Brazil read a week of business hours.
const SUNDAY = 0;
const WEEK_ORDER = [...WEEKDAYS.keys()].filter((day) => day !== SUNDAY).concat(SUNDAY);
// H-233: "não há atendimento" is never said (the professional books outside the hours too).
const CLOSED_OTHERWISE = 'Nos outros dias não há horários para marcar.';
const RANGE_JOIN = ' e ';
const TIME_LENGTH = 5; // "HH:MM" from an ISO time
const TIME_START = 11; // index of HH in "1970-01-01THH:MM:SS.sssZ"
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

const timeOf = (date: Date) => date.toISOString().slice(TIME_START, TIME_START + TIME_LENGTH);

/** "07:00 às 12:00 e 14:00 às 20:00" for one weekday; empty when closed that day. */
function windowsOf(rules: readonly HoursRule[], weekday: number): string {
  return rules
    .filter((rule) => rule.weekday === weekday)
    .sort((a, b) => a.startTime.getTime() - b.startTime.getTime())
    .map((rule) => `${timeOf(rule.startTime)} às ${timeOf(rule.endTime)}`)
    .join(RANGE_JOIN);
}

export function hoursLines(rules: readonly HoursRule[]): string[] {
  if (rules.length === 0) return [];
  const days = WEEK_ORDER.flatMap((weekday) => {
    const windows = windowsOf(rules, weekday);
    return windows ? [`${WEEKDAYS[weekday] ?? ''}: ${windows}`] : [];
  });
  return [...days, CLOSED_OTHERWISE];
}

/**
 * H-99 (lab batch 8: "hoje não há atendimento" on an open Tuesday, when the roteiro sent the
 * same-day request to the professional): today's hours as a fact in the state, so the model never
 * has to cross the weekday of "Agora" with the week. Without rules the hours are unknown: nothing.
 */
export function todayLine(
  rules: readonly HoursRule[],
  now: Date,
  timezone: string,
): string | undefined {
  if (rules.length === 0) return undefined;
  const weekday = localWeekday(now, timezone);
  const day = (WEEKDAYS[weekday] ?? '').toLowerCase();
  const windows = windowsOf(rules, weekday);
  return windows
    ? `Hoje (${day}) há atendimento das ${windows}. ${TODAY_OPEN}`
    : `Hoje (${day}) não há horários para marcar.`;
}

const TODAY_OPEN =
  'Não diga que hoje não há atendimento nem que está fechado: sem vaga é "não há horário livre"; pedido que vai ao profissional é "ele responde por aqui".';

function localWeekday(now: Date, timezone: string): number {
  const local = localParts(now, timezone);
  return new Date(Date.UTC(local.year, local.month - 1, local.day)).getUTCDay();
}

export function cancellationText(
  noticeMinutes: number,
  moveMinutes: number = noticeMinutes,
): string | undefined {
  if (moveMinutes === noticeMinutes)
    return noticeMinutes > 0
      ? `Cancelamento ou remarcação com pelo menos ${spanText(noticeMinutes)} de antecedência.`
      : undefined;
  // H-292: the clinic gave moving a visit its own notice.
  return `${noticeLine('Cancelamento', noticeMinutes)} ${noticeLine('Remarcação', moveMinutes)} O prazo para remarcar é esse, mesmo que a política de cancelamento peça mais.`;
}

const noticeLine = (what: string, minutes: number): string =>
  minutes > 0
    ? `${what} com pelo menos ${spanText(minutes)} de antecedência.`
    : `${what} a qualquer momento antes do horário.`;

function spanText(noticeMinutes: number): string {
  const hours = Math.round(noticeMinutes / MINUTES_PER_HOUR);
  return hours % HOURS_PER_DAY === 0 && hours > HOURS_PER_DAY
    ? `${String(hours / HOURS_PER_DAY)} dias`
    : `${String(hours)} horas`;
}

/** Whether the local clock of `timezone` is inside one of the weekly windows at `now`. */
export function withinHours(rules: readonly HoursRule[], now: Date, timezone: string): boolean {
  const local = localParts(now, timezone);
  const weekday = localWeekday(now, timezone);
  const minuteOf = (date: Date) => date.getUTCHours() * MINUTES_PER_HOUR + date.getUTCMinutes();
  return rules.some(
    (rule) =>
      rule.weekday === weekday &&
      minuteOf(rule.startTime) <= local.minuteOfDay &&
      local.minuteOfDay < minuteOf(rule.endTime),
  );
}

/**
 * H-70: true when the owner chose "only say the professional answers next business day" and the
 * clinic is closed now. Without any rule the hours are unknown, so nothing is held back.
 */
export function nextDayOnly(
  tenant: { outsideHours: OutsideHours; availability: readonly HoursRule[]; timezone: string },
  now: Date,
): boolean {
  return (
    tenant.outsideHours === OutsideHours.nextBusinessDay &&
    tenant.availability.length > 0 &&
    !withinHours(tenant.availability, now, tenant.timezone)
  );
}

/** Owner, 07/12/2026 (gold labels, H-100): the first reply greets by the local time of day. */
export const Greeting = { morning: 'Bom dia', afternoon: 'Boa tarde', night: 'Boa noite' } as const;
export type Greeting = (typeof Greeting)[keyof typeof Greeting];
/** Hour of day each greeting starts at. */
const GreetingFrom = { morning: 5, afternoon: 12, night: 18 } as const;
const MORNING_FROM = GreetingFrom.morning * MINUTES_PER_HOUR;
const AFTERNOON_FROM = GreetingFrom.afternoon * MINUTES_PER_HOUR;
const NIGHT_FROM = GreetingFrom.night * MINUTES_PER_HOUR;

export function greetingAt(now: Date, timezone: string): Greeting {
  const { minuteOfDay } = localParts(now, timezone);
  if (minuteOfDay >= NIGHT_FROM || minuteOfDay < MORNING_FROM) return Greeting.night;
  return minuteOfDay < AFTERNOON_FROM ? Greeting.morning : Greeting.afternoon;
}
