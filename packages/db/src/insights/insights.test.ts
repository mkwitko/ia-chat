import { randomUUID } from 'node:crypto';
import { RiskReason } from '@app/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createDb,
  InsightQuery,
  INSIGHT_QUERIES,
  runInsight,
  worthACall,
  type InsightAnswer,
} from '../index.ts';
import { JANUARY, NOW, seedInsights, TIMEZONE } from './insights-fixtures.ts';

// JOR-06 (H-132, H-133): every catalog question against a hand-counted fictitious month. Two
// tenants hold the same rows, so any leak across tenants doubles a number.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
let tenantA = '';
let bookings = new Map<string, string>();

async function tenant(): Promise<{ id: string; bookings: Map<string, string> }> {
  const row = await db.client.tenant.create({
    data: { name: 'Insights (fictício)', slug: `jor06-${randomUUID()}`, timezone: TIMEZONE },
  });
  return { id: row.id, bookings: await db.withTenant(row.id, (tx) => seedInsights(tx, row.id)) };
}

beforeAll(async () => {
  ({ id: tenantA, bookings } = await tenant());
  await tenant();
});
afterAll(() => db.client.$disconnect());

const ask = (queryId: InsightQuery, withNames = true): Promise<InsightAnswer> =>
  db.withTenant(tenantA, (tx) =>
    runInsight(tx, queryId, { range: JANUARY, now: NOW, timezone: TIMEZONE, withNames }),
  );
const lines = (result: InsightAnswer) =>
  result.rows.map(({ group, key, count, of, percent }) => [group, key, count, of, percent]);

describe('insight catalog over January 2027', () => {
  it('conversion per stage: of 6 who wrote, 5 saw times, 2 booked, 1 came', async () => {
    const result = await ask(InsightQuery.conversionByStage);
    expect(result.total).toBe(6);
    expect(lines(result)).toEqual([
      ['', 'wrote', 6, null, null],
      ['', 'slots_offered', 5, 6, 83],
      ['', 'booked', 2, 6, 33],
      ['', 'attended', 1, 6, 17],
    ]);
  });

  it('abandonment: where 3 stopped; no share under 5 cases', async () => {
    const result = await ask(InsightQuery.abandonmentByStage);
    expect(result.total).toBe(3);
    expect(lines(result)).toEqual([
      ['', 'slots_offered', 2, 3, null],
      ['', 'interest', 1, 3, null],
    ]);
  });

  it('leads per service, a contact counted once in the total', async () => {
    const result = await ask(InsightQuery.leadsByService);
    expect(result.total).toBe(5);
    expect(result.rows.map(({ label, count, of }) => [label, count, of])).toEqual([
      ['Sessão', 2, 4],
      ['Avaliação', 0, 1],
    ]);
  });

  it('asked the price and did not book: names only with customers.read', async () => {
    const result = await ask(InsightQuery.priceNoBooking);
    expect(result.total).toBe(2);
    expect(lines(result)).toEqual([['', 'not_booked', 2, 3, null]]);
    expect(result.people?.map((one) => one.name).sort()).toEqual(['Paciente 2', 'Paciente 3']);
    expect((await ask(InsightQuery.priceNoBooking, false)).people).toBeNull();
  });

  it('awaiting a reply for more than 2 h right now', async () => {
    const result = await ask(InsightQuery.awaitingReply);
    expect(result.total).toBe(1);
    expect(result.people?.map((one) => one.name)).toEqual(['Paciente 3']);
  });

  it('unanswered questions of the period and how many are still open', async () => {
    const result = await ask(InsightQuery.unansweredQuestions);
    expect(result.total).toBe(3);
    expect(lines(result)).toEqual([
      ['', 'pending', 2, 3, null],
      ['', 'answered', 1, 3, null],
    ]);
  });

  it('bookings by who booked and by origin; a reschedule is not a new booking', async () => {
    const result = await ask(InsightQuery.bookingsBySource);
    expect(result.total).toBe(6);
    expect(lines(result)).toEqual([
      ['creator', 'human', 4, 6, 67],
      ['creator', 'ai', 1, 6, 17],
      ['creator', 'link', 1, 6, 17],
      ['origin', 'whatsapp_direct', 4, 6, 67],
      ['origin', 'referral', 2, 6, 33],
    ]);
  });

  it('occupancy by local weekday and period, cancelled ones left out', async () => {
    const result = await ask(InsightQuery.occupancyByDayPeriod);
    expect(result.total).toBe(7);
    const sorted = lines(result).sort((a, b) => String(a).localeCompare(String(b)));
    expect(sorted).toEqual([
      ['1', 'morning', 1, 7, 14],
      ['2', 'afternoon', 1, 7, 14],
      ['6', 'afternoon', 2, 7, 29],
      ['6', 'morning', 2, 7, 29],
      ['7', 'morning', 1, 7, 14],
    ]);
  });

  it('free slots of the next 7 days per local day, for the shortest service', async () => {
    const result = await ask(InsightQuery.emptySlotsNextWeek);
    expect(result.rows.map((one) => one.key).slice(0, 4)).toEqual([
      '2027-01-18',
      '2027-01-19',
      '2027-01-20',
      '2027-01-21',
    ]);
    expect(result.rows.slice(0, 4).every((one) => one.count === 6)).toBe(true);
    expect(result.total).toBe(result.rows.reduce((sum, one) => sum + one.count, 0));
  });

  it('every catalog id runs', async () => {
    for (const id of INSIGHT_QUERIES) expect((await ask(id)).queryId).toBe(id);
  });
});

describe('worthACall (H-132)', () => {
  const statuses = () =>
    db.withTenant(tenantA, async (tx) =>
      (await tx.appointment.findMany({ orderBy: { id: 'asc' } })).map((one) => one.status),
    );

  it('lists unconfirmed bookings of the next 2 days with each reason, soonest first', async () => {
    const before = await statuses();
    const list = await db.withTenant(tenantA, (tx) => worthACall(tx, NOW));
    expect(list.map(({ id, reasons }) => [id, reasons])).toEqual([
      [bookings.get('ap6'), [RiskReason.reminderUnanswered]],
      [bookings.get('ap2'), [RiskReason.firstVisit, RiskReason.bookedFarAhead]],
      [bookings.get('ap4'), [RiskReason.earlierNoShow]],
      [bookings.get('ap5c'), [RiskReason.rescheduledOften]],
    ]);
    // Reading the risk never changes an appointment.
    expect(await statuses()).toEqual(before);
  });
});
