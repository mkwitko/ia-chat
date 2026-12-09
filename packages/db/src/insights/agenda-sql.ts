import { localParts, MS_PER_DAY, periodOf, type Interval } from '@app/core';
import { Prisma } from '../../generated/prisma/client.ts';
import { AppointmentStatus } from '../../generated/prisma/enums.ts';
import { slotsIn } from '../agenda/availability.ts';
import { isoDay } from '../agenda/day.ts';
import type { Tx } from '../index.ts';
import { answer, InsightQuery, row, type InsightAnswer, type InsightInput } from './catalog.ts';

// JOR-06 (H-133): agenda questions. Bookings and their weekday and period are rows; free time is
// the same `availableSlots` the assistant offers.

const CREATOR = 'creator';
const ORIGIN = 'origin';
const NEXT_DAYS = 7;
const SUNDAY = 0;
const ISO_SUNDAY = 7;

interface Counted {
  key: string;
  count: number;
}

/** Bookings made in the period (a reschedule is not a new one), by who booked and by origin. */
export async function bookingsBySource(tx: Tx, input: InsightInput): Promise<InsightAnswer> {
  const { start, end } = input.range;
  const made = Prisma.sql`a.created_at >= ${start} and a.created_at < ${end}
    and a.rescheduled_from_id is null`;
  const [creators, origins] = await Promise.all([
    tx.$queryRaw<Counted[]>`
      select a.created_by::text as key, count(*)::int as count from appointments a
      where ${made} group by a.created_by order by count desc, key`,
    tx.$queryRaw<Counted[]>`
      select c.origin::text as key, count(*)::int as count from appointments a
      join contacts c on c.id = a.contact_id where ${made} group by c.origin order by count desc, key`,
  ]);
  const total = creators.reduce((sum, one) => sum + one.count, 0);
  const rows = (group: string, counts: Counted[]) =>
    counts.map(({ key, count }) => row({ group, key, count, of: total }));
  return answer(InsightQuery.bookingsBySource, {
    total,
    rows: [...rows(CREATOR, creators), ...rows(ORIGIN, origins)],
  });
}

/** ISO weekday (1 = Monday … 7 = Sunday) of a local calendar date. */
const isoWeekday = ({ year, month, day }: { year: number; month: number; day: number }) => {
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday === SUNDAY ? ISO_SUNDAY : weekday;
};

/** Appointments held in the period (not cancelled), by local weekday and period of the day. */
export async function occupancyByDayPeriod(tx: Tx, input: InsightInput): Promise<InsightAnswer> {
  const { start, end } = input.range;
  const held = await tx.appointment.findMany({
    where: { startsAt: { gte: start, lt: end }, status: { not: AppointmentStatus.cancelled } },
    select: { startsAt: true },
  });
  const buckets = new Map<string, Counted & { group: string }>();
  for (const { startsAt } of held) {
    const parts = localParts(startsAt, input.timezone);
    const group = String(isoWeekday(parts));
    const key = periodOf(parts.minuteOfDay);
    const id = `${group}:${key}`;
    const bucket = buckets.get(id) ?? { group, key, count: 0 };
    buckets.set(id, { ...bucket, count: bucket.count + 1 });
  }
  // ponytail: a share of the bookings, not of open hours; capacity per day needs the rules and
  // time off folded per date. Add when the owner asks "quão cheio".
  const sorted = [...buckets.values()].sort((a, b) => b.count - a.count);
  return answer(InsightQuery.occupancyByDayPeriod, {
    total: held.length,
    rows: sorted.map((one) => row({ ...one, of: held.length })),
  });
}

/** Free slots in the next 7 days, per local day, for the shortest service any patient can book. */
export async function emptySlotsNextWeek(tx: Tx, input: InsightInput): Promise<InsightAnswer> {
  const shortest = await tx.service.findFirst({
    where: { active: true, visibleToPatient: true },
    orderBy: { durationMinutes: 'asc' },
    select: { durationMinutes: true },
  });
  if (!shortest) return answer(InsightQuery.emptySlotsNextWeek, { total: 0 });
  const professionals = await tx.professional.findMany({ select: { id: true } });
  const window = {
    timezone: input.timezone,
    durationMinutes: shortest.durationMinutes,
    from: input.now,
    to: new Date(input.now.getTime() + NEXT_DAYS * MS_PER_DAY),
    now: input.now,
  };
  // ponytail: Google busy time is not subtracted here (no external call in a report).
  const lists = await Promise.all(
    professionals.map(({ id }) => slotsIn(tx, { ...window, professionalId: id })),
  );
  const perDay = countByDay(lists.flat(), input.timezone);
  return answer(InsightQuery.emptySlotsNextWeek, {
    total: lists.reduce((sum, list) => sum + list.length, 0),
    rows: [...perDay].map(([key, count]) => row({ key, count })),
  });
}

function countByDay(slots: Interval[], timezone: string): Map<string, number> {
  const perDay = new Map<string, number>();
  for (const slot of [...slots].sort((a, b) => a.start.getTime() - b.start.getTime())) {
    const day = isoDay(localParts(slot.start, timezone));
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
  }
  return perDay;
}
