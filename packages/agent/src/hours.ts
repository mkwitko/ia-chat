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
const CLOSED_OTHERWISE = 'Nos outros dias não há atendimento.';
const RANGE_JOIN = ' e ';
const TIME_LENGTH = 5; // "HH:MM" from an ISO time
const TIME_START = 11; // index of HH in "1970-01-01THH:MM:SS.sssZ"
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

const timeOf = (date: Date) => date.toISOString().slice(TIME_START, TIME_START + TIME_LENGTH);

export function hoursLines(rules: readonly HoursRule[]): string[] {
  if (rules.length === 0) return [];
  const days = WEEK_ORDER.flatMap((weekday) => {
    const windows = rules
      .filter((rule) => rule.weekday === weekday)
      .sort((a, b) => a.startTime.getTime() - b.startTime.getTime())
      .map((rule) => `${timeOf(rule.startTime)} às ${timeOf(rule.endTime)}`);
    return windows.length ? [`${WEEKDAYS[weekday] ?? ''}: ${windows.join(RANGE_JOIN)}`] : [];
  });
  return [...days, CLOSED_OTHERWISE];
}

export function cancellationText(noticeMinutes: number): string | undefined {
  if (noticeMinutes <= 0) return undefined;
  const hours = Math.round(noticeMinutes / MINUTES_PER_HOUR);
  const span =
    hours % HOURS_PER_DAY === 0 && hours > HOURS_PER_DAY
      ? `${String(hours / HOURS_PER_DAY)} dias`
      : `${String(hours)} horas`;
  return `Cancelamento ou remarcação com pelo menos ${span} de antecedência.`;
}

/** Whether the local clock of `timezone` is inside one of the weekly windows at `now`. */
export function withinHours(rules: readonly HoursRule[], now: Date, timezone: string): boolean {
  const local = localParts(now, timezone);
  const weekday = new Date(Date.UTC(local.year, local.month - 1, local.day)).getUTCDay();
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
