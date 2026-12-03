import { NotificationsCopy as Copy } from './notifications-copy';

// Mirrors packages/core/src/reminders/offsets.ts (the web does not import server code).

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1_440;
const DAYS_PER_WEEK = 7;
const MINUTES_PER_WEEK = DAYS_PER_WEEK * MINUTES_PER_DAY;
const TWO_DAYS = 2_880;
const TWO_HOURS = 120;
export const MAX_REMINDERS = 3;

/** The owner's presets (03/12/2026): 1 week, 2 days, 1 day, 2 hours, 1 hour before. */
const PRESETS: readonly number[] = [
  MINUTES_PER_WEEK,
  TWO_DAYS,
  MINUTES_PER_DAY,
  TWO_HOURS,
  MINUTES_PER_HOUR,
];

const earliestFirst = (offsets: readonly number[]) => [...offsets].sort((a, b) => b - a);

/** Turns one reminder on or off; a fourth is not added. */
export function toggleOffset(offsets: readonly number[], minutes: number): number[] {
  if (offsets.includes(minutes)) return offsets.filter((offset) => offset !== minutes);
  if (offsets.length >= MAX_REMINDERS) return [...offsets];
  return earliestFirst([...offsets, minutes]);
}

export interface ReminderChoice {
  minutes: number;
  on: boolean;
}

/** The presets plus any saved time that is not one of them, so it can be turned off. */
export function reminderChoices(offsets: readonly number[]): ReminderChoice[] {
  const all = earliestFirst([...new Set([...PRESETS, ...offsets])]);
  return all.map((minutes) => ({ minutes, on: offsets.includes(minutes) }));
}

/** "1 semana antes", "2 dias antes", "1h30 antes". */
export function offsetLabel(minutes: number): string {
  if (minutes % MINUTES_PER_WEEK === 0) return Copy.before.weeks(minutes / MINUTES_PER_WEEK);
  if (minutes % MINUTES_PER_DAY === 0) return Copy.before.days(minutes / MINUTES_PER_DAY);
  if (minutes < MINUTES_PER_HOUR) return Copy.before.minutes(minutes);
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const rest = minutes % MINUTES_PER_HOUR;
  return rest === 0 ? Copy.before.hours(hours) : Copy.before.hoursAndMinutes(hours, rest);
}
