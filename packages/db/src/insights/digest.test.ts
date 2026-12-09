import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createDb,
  DigestAction,
  digestActions,
  InsightQuery,
  readDigest,
  runInsight,
} from '../index.ts';
import { JANUARY, NOW, seedInsights, TIMEZONE } from './insights-fixtures.ts';

// H-170: the weekly digest is four counts from the insight catalog and at most two next actions.
// Same fictitious January 2027 as the catalog tests; a second tenant holds the same rows.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
let tenantA = '';
const JAN_FIRST = new Date('2027-01-02T12:00:00Z');
const DEC_FIRST = new Date('2026-12-02T12:00:00Z');
const NEW_IN_JANUARY = 4;

async function tenant(): Promise<string> {
  const row = await db.client.tenant.create({
    data: { name: 'Resumo (fictício)', slug: `h170-${randomUUID()}`, timezone: TIMEZONE },
  });
  await db.withTenant(row.id, async (tx) => {
    await seedInsights(tx, row.id);
    const contacts = await tx.contact.findMany({ orderBy: { name: 'asc' } });
    for (const [index, { id }] of contacts.entries())
      await tx.contact.update({
        where: { id },
        data: { createdAt: index < NEW_IN_JANUARY ? JAN_FIRST : DEC_FIRST },
      });
  });
  return row.id;
}

beforeAll(async () => {
  tenantA = await tenant();
  await tenant();
});
afterAll(() => db.client.$disconnect());

const digest = () =>
  db.withTenant(tenantA, (tx) => readDigest(tx, { range: JANUARY, now: NOW, timezone: TIMEZONE }));

describe('readDigest', () => {
  it('counts new contacts, bookings, interested who have not booked and empty slots', async () => {
    const result = await digest();
    const empty = await db.withTenant(tenantA, (tx) =>
      runInsight(tx, InsightQuery.emptySlotsNextWeek, {
        range: JANUARY,
        now: NOW,
        timezone: TIMEZONE,
        withNames: false,
      }),
    );
    expect(result).toMatchObject({ newContacts: NEW_IN_JANUARY, booked: 2, interested: 2 });
    expect(result.emptySlots).toBe(empty.total);
    expect(result.emptySlots).toBeGreaterThan(0);
  });

  it('carries only numbers and action codes: no names, no ids, no text', async () => {
    const keys = Object.keys(await digest()).sort((a, b) => a.localeCompare(b));
    expect(keys).toEqual(['actions', 'booked', 'emptySlots', 'interested', 'newContacts']);
  });
});

describe('digestActions', () => {
  it('suggests the price follow-up first, then the empty slots, only when there is something', () => {
    const base = { newContacts: 0, booked: 0 };
    expect(digestActions({ ...base, interested: 3, emptySlots: 9 })).toEqual([
      DigestAction.priceNoBooking,
      DigestAction.emptySlots,
    ]);
    expect(digestActions({ ...base, interested: 0, emptySlots: 9 })).toEqual([
      DigestAction.emptySlots,
    ]);
    expect(digestActions({ ...base, interested: 0, emptySlots: 0 })).toEqual([]);
  });
});
