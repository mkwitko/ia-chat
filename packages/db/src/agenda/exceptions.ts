import {
  addDays,
  isNationalHoliday,
  weekdayOf,
  zonedToUtc,
  type DayOverride,
  type LocalDate,
  type OnRequest,
} from '@app/core';
import { AvailabilityExceptionKind } from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';

// Spec 05, "Dias sob consulta e horários por data": the rows of `availability_exceptions` as the
// inputs `availableSlots` takes.

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1_440;
const MS_PER_DAY = 86_400_000;

interface ExceptionRow {
  kind: AvailabilityExceptionKind;
  weekday: number | null;
  onDate: Date | null;
  startTime: Date | null;
  endTime: Date | null;
}

const localDate = (date: Date) => ({
  year: date.getUTCFullYear(),
  month: date.getUTCMonth() + 1,
  day: date.getUTCDate(),
});

const minuteOf = (time: Date) => time.getUTCHours() * MINUTES_PER_HOUR + time.getUTCMinutes();

export interface Exceptions {
  onRequest: OnRequest;
  dayOverrides: DayOverride[];
}

const isOnRequest = (row: ExceptionRow) => row.kind === AvailabilityExceptionKind.on_request;

function onRequestOf(rows: readonly ExceptionRow[]): OnRequest {
  const own = rows.filter(isOnRequest);
  return {
    weekdays: own.flatMap((row) => (row.weekday === null ? [] : [row.weekday])),
    dates: own.flatMap((row) => (row.onDate ? [localDate(row.onDate)] : [])),
  };
}

/** The `hours` rows grouped by date: one override per date, with all its windows. */
function overridesOf(rows: readonly ExceptionRow[]): DayOverride[] {
  const byDate = new Map<number, DayOverride>();
  for (const row of rows) {
    if (isOnRequest(row) || !row.onDate || !row.startTime || !row.endTime) continue;
    const key = row.onDate.getTime();
    const window = {
      startMinute: minuteOf(row.startTime),
      endMinute: minuteOf(row.endTime) || MINUTES_PER_DAY,
    };
    const day = byDate.get(key) ?? { date: localDate(row.onDate), windows: [] };
    byDate.set(key, { ...day, windows: [...day.windows, window] });
  }
  return [...byDate.values()];
}

export function toExceptions(rows: readonly ExceptionRow[]): Exceptions {
  return { onRequest: onRequestOf(rows), dayOverrides: overridesOf(rows) };
}

/**
 * H-255: a national holiday is a day on request, unless the professional gave that date its own
 * hours. The assistant used to offer times on 25/12 to anyone who asked.
 */
function holidaysIn(from: Date, to: Date, rows: readonly ExceptionRow[]): LocalDate[] {
  const opened = new Set(rows.flatMap((row) => (isOnRequest(row) ? [] : [row.onDate?.getTime()])));
  const days: LocalDate[] = [];
  const first = localDate(new Date(from.getTime() - MS_PER_DAY));
  const last = to.getTime() + MS_PER_DAY;
  for (let day = first; midnightOf(day).getTime() <= last; day = addDays(day, 1))
    if (isNationalHoliday(day) && !opened.has(midnightOf(day).getTime())) days.push(day);
  return days;
}

/** The date as the `date` columns store it. */
const midnightOf = ({ year, month, day }: LocalDate) => new Date(Date.UTC(year, month - 1, day));

/** The professional's exceptions that can touch the range (dates inside it, plus weekly ones). */
export async function loadExceptions(
  tx: Tx,
  { professionalId, from, to }: { professionalId: string; from: Date; to: Date },
): Promise<Exceptions> {
  const rows = await tx.availabilityException.findMany({
    where: {
      professionalId,
      OR: [
        { onDate: null },
        {
          onDate: {
            gte: new Date(from.getTime() - MS_PER_DAY),
            lte: new Date(to.getTime() + MS_PER_DAY),
          },
        },
      ],
    },
  });
  const { onRequest, dayOverrides } = toExceptions(rows);
  const dates = [...onRequest.dates, ...holidaysIn(from, to, rows)];
  return { onRequest: { ...onRequest, dates }, dayOverrides };
}

/**
 * True when the local day is on request for every professional who could take it (the named one,
 * or all of them): there the assistant offers no slot and says the professional arranges it.
 */
export async function dayOnRequest(
  tx: Tx,
  { professionalId, date }: { professionalId: string | undefined; date: LocalDate },
): Promise<boolean> {
  const weekday = weekdayOf(date);
  const onDate = midnightOf(date);
  const [professionals, rows] = await Promise.all([
    tx.professional.findMany({ where: professionalId ? { id: professionalId } : {} }),
    tx.availabilityException.findMany({
      where: {
        OR: [{ kind: AvailabilityExceptionKind.on_request, weekday }, { onDate }],
        ...(professionalId ? { professionalId } : {}),
      },
      select: { professionalId: true, kind: true },
    }),
  ]);
  const withKind = (kind: AvailabilityExceptionKind) =>
    new Set(rows.filter((row) => row.kind === kind).map((row) => row.professionalId));
  const flagged = withKind(AvailabilityExceptionKind.on_request);
  const opened = withKind(AvailabilityExceptionKind.hours);
  const holiday = isNationalHoliday(date);
  return (
    professionals.length > 0 &&
    professionals.every(({ id }) => flagged.has(id) || (holiday && !opened.has(id)))
  );
}

/** True when nobody has hours that day: on request, a holiday, or a time off over the whole day. */
export async function closedOn(
  tx: Tx,
  { date, timezone }: { date: LocalDate; timezone: string },
): Promise<boolean> {
  if (await dayOnRequest(tx, { professionalId: undefined, date })) return true;
  const start = zonedToUtc(date, 0, timezone);
  const end = zonedToUtc(addDays(date, 1), 0, timezone);
  const [professionals, off] = await Promise.all([
    tx.professional.count(),
    tx.timeOff.groupBy({
      by: ['professionalId'],
      where: { startsAt: { lte: start }, endsAt: { gte: end } },
    }),
  ]);
  return professionals > 0 && off.length >= professionals;
}
