import { weekdayOf, type DayOverride, type LocalDate, type OnRequest } from '@app/core';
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
  return toExceptions(rows);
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
  const onDate = new Date(Date.UTC(date.year, date.month - 1, date.day));
  const [professionals, rows] = await Promise.all([
    tx.professional.findMany({ where: professionalId ? { id: professionalId } : {} }),
    tx.availabilityException.findMany({
      where: {
        kind: AvailabilityExceptionKind.on_request,
        OR: [{ weekday }, { onDate }],
        ...(professionalId ? { professionalId } : {}),
      },
      select: { professionalId: true },
    }),
  ]);
  const flagged = new Set(rows.map((row) => row.professionalId));
  return professionals.length > 0 && professionals.every((one) => flagged.has(one.id));
}
