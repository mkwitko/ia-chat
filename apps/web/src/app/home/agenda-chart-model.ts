import { addDaysIso, dayOf } from '../agenda/agenda-dates';

// The Início chart (owner, 02/12/2026): the agenda's two weeks around today, one bar per day.

/** A week behind (what happened) and a week ahead (what is booked); the agenda API caps at 14. */
export const CHART_DAYS = 14;
export const DAYS_BEHIND = 6;

const Status = { completed: 'completed', noShow: 'no_show', cancelled: 'cancelled' } as const;

export interface ChartDay {
  day: string;
  attended: number;
  noShow: number;
  /** Booked and not marked yet: still to come, or past and waiting for "veio ou faltou". */
  open: number;
}

/** The first day of the chart, a week before today. */
export const chartStart = (today: string) => addDaysIso(today, -DAYS_BEHIND);

/** One entry per day from `start`, cancelled appointments left out. */
export function chartDays(
  appointments: readonly { startsAt: string; status: string }[],
  start: string,
  timezone: string,
): ChartDay[] {
  const days = Array.from({ length: CHART_DAYS }, (_, index) => ({
    day: addDaysIso(start, index),
    attended: 0,
    noShow: 0,
    open: 0,
  }));
  const byDay = new Map(days.map((entry) => [entry.day, entry]));
  for (const item of appointments) {
    const entry = byDay.get(dayOf(item.startsAt, timezone));
    if (!entry || item.status === Status.cancelled) continue;
    if (item.status === Status.completed) entry.attended += 1;
    else if (item.status === Status.noShow) entry.noShow += 1;
    else entry.open += 1;
  }
  return days;
}

export const totalOf = (day: ChartDay) => day.attended + day.noShow + day.open;
