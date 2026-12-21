import { dayOf, lastDayOf, shortDay, timeLabel } from './agenda-dates';
import { TimeOffKind, type TimeOffItem } from './agenda-api';
import { ExceptionsCopy as Copy } from './exceptions-copy';
import type { Exceptions } from './exceptions-model';

// "Datas diferentes": time offs and the dates of the exceptions, in one list.

const MIDNIGHT = '00:00';

export const DateSource = { timeOff: 'timeOff', exception: 'exception' } as const;

export interface DateEntry {
  /** Unique in the list. */
  key: string;
  source: (typeof DateSource)[keyof typeof DateSource];
  /** Time off id, or the exception date. */
  ref: string;
  /** First and last local day (`YYYY-MM-DD`). */
  from: string;
  to: string;
  /** "Não atende", "Horário diferente: 9:00–12:00", "Sob consulta". */
  label: string;
  detail: string | null;
}

interface Input {
  timeOffs: readonly TimeOffItem[];
  exceptions: Exceptions;
  timezone: string;
  /** Local day; entries that ended before it are left out. */
  today: string;
}

function ofTimeOff(off: TimeOffItem, timezone: string): DateEntry {
  const partial = timeLabel(off.startsAt, timezone) !== MIDNIGHT;
  const times = partial
    ? Copy.atTimes(timeLabel(off.startsAt, timezone), timeLabel(off.endsAt, timezone))
    : null;
  const vacation = off.kind === TimeOffKind.vacation;
  return {
    key: `${DateSource.timeOff}-${off.id}`,
    source: DateSource.timeOff,
    ref: off.id,
    from: dayOf(off.startsAt, timezone),
    to: lastDayOf(off.endsAt, timezone),
    label: vacation ? Copy.vacation : Copy.off,
    detail: [times, off.reason].filter(Boolean).join(' · ') || null,
  };
}

function ofException(date: string, label: string): DateEntry {
  const key = `${DateSource.exception}-${date}`;
  return {
    key,
    source: DateSource.exception,
    ref: date,
    from: date,
    to: date,
    label,
    detail: null,
  };
}

/** Upcoming dates from both sources, earliest first. */
export function mergeDates({ timeOffs, exceptions, timezone, today }: Input): DateEntry[] {
  const entries = [
    ...timeOffs.map((off) => ofTimeOff(off, timezone)),
    ...exceptions.overrides.map((one) =>
      ofException(one.date, Copy.hours(...hoursOf(one.windows))),
    ),
    ...exceptions.dates.map((date) => ofException(date, Copy.onRequest)),
  ];
  return entries
    .filter((entry) => entry.to >= today)
    .toSorted((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
}

function hoursOf(windows: readonly { start: string; end: string }[]): [string, string] {
  return [windows[0]?.start ?? '', windows.at(-1)?.end ?? ''];
}

/** "04/01" or "04/01 a 10/01". */
export const entryDays = (entry: DateEntry): string =>
  Copy.range(shortDay(entry.from), shortDay(entry.to));
