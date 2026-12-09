import { randomUUID } from 'node:crypto';
import { FactKind, FactSource } from '@app/core';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, DayPeriod, type Tx } from '../index.ts';
import {
  confirmContactFact,
  listContactFacts,
  recordPatientFacts,
  removeContactFact,
} from './facts.ts';

// JOR-03 (H-127): the professional wins and never expires; the patient's expire; the database
// refuses a value that does not match its kind. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-01-10T12:00:00Z');
const AFTER_EXPIRY = new Date('2027-08-01T12:00:00Z');
const MORNING = { kind: FactKind.preferredPeriod, period: DayPeriod.morning } as const;
const MONDAYS = { kind: FactKind.preferredWeekdays, weekdays: [1] };

let tenantId = '';
let contactId = '';
let serviceId = '';

const inTenant = <T>(fn: (tx: Tx) => Promise<T>) => db.withTenant(tenantId, fn);

beforeEach(async () => {
  const tenant = await db.client.tenant.create({
    data: { name: 'Fatos (fictício)', slug: `f-${randomUUID()}` },
  });
  tenantId = tenant.id;
  await inTenant(async (tx) => {
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Cliente Fictício' },
    });
    const service = await tx.service.create({
      data: { tenantId, name: 'Ajuste', durationMinutes: 30, priceCents: 10_000 },
    });
    contactId = contact.id;
    serviceId = service.id;
  });
});

const record = (values: Parameters<typeof recordPatientFacts>[1]['values'], now = NOW) =>
  inTenant((tx) => recordPatientFacts(tx, { tenantId, contactId, values, now }));

describe('contact facts (H-127)', () => {
  it('records what the patient said, with a 180-day expiry, and lists it with the service', async () => {
    await record([MORNING, { kind: FactKind.serviceInterest, serviceId }]);
    const facts = await inTenant((tx) => listContactFacts(tx, contactId, NOW));
    expect(facts.map((fact) => [fact.kind, fact.source])).toEqual([
      [FactKind.preferredPeriod, FactSource.patient],
      [FactKind.serviceInterest, FactSource.patient],
    ]);
    expect(facts[1]?.serviceName).toBe('Ajuste');
    expect(facts[0]?.expiresAt?.getTime()).toBeGreaterThan(NOW.getTime());
  });

  it('a new statement replaces the old one of the same kind', async () => {
    await record([MORNING]);
    await record([{ kind: FactKind.preferredPeriod, period: DayPeriod.evening }]);
    const facts = await inTenant((tx) => listContactFacts(tx, contactId, NOW));
    expect(facts.map((fact) => fact.period)).toEqual([DayPeriod.evening]);
  });

  it('an expired fact is not listed', async () => {
    await record([MORNING]);
    expect(await inTenant((tx) => listContactFacts(tx, contactId, AFTER_EXPIRY))).toEqual([]);
  });

  it('confirming a time preference moves it to the file columns', async () => {
    await record([MORNING, MONDAYS]);
    await inTenant((tx) =>
      confirmContactFact(tx, { contactId, kind: FactKind.preferredPeriod, now: NOW }),
    );
    await inTenant((tx) =>
      confirmContactFact(tx, { contactId, kind: FactKind.preferredWeekdays, now: NOW }),
    );
    const contact = await inTenant((tx) =>
      tx.contact.findUniqueOrThrow({ where: { id: contactId } }),
    );
    expect([contact.preferredPeriod, contact.preferredWeekdays]).toEqual([DayPeriod.morning, [1]]);
    expect(await inTenant((tx) => listContactFacts(tx, contactId, NOW))).toEqual([]);
  });

  it('a confirmed service is the professional’s: never expires and the patient cannot overwrite it', async () => {
    await record([{ kind: FactKind.serviceInterest, serviceId }]);
    await inTenant((tx) =>
      confirmContactFact(tx, { contactId, kind: FactKind.serviceInterest, now: NOW }),
    );
    const other = await inTenant((tx) =>
      tx.service.create({ data: { tenantId, name: 'Outro', durationMinutes: 30, priceCents: 1 } }),
    );
    await record([{ kind: FactKind.serviceInterest, serviceId: other.id }]);
    const [fact] = await inTenant((tx) => listContactFacts(tx, contactId, AFTER_EXPIRY));
    expect(fact).toMatchObject({ source: FactSource.professional, serviceId, expiresAt: null });
  });

  it('removes one fact', async () => {
    await record([MORNING, MONDAYS]);
    expect(
      await inTenant((tx) => removeContactFact(tx, { contactId, kind: FactKind.preferredPeriod })),
    ).toBe(true);
    const facts = await inTenant((tx) => listContactFacts(tx, contactId, NOW));
    expect(facts.map((fact) => fact.kind)).toEqual([FactKind.preferredWeekdays]);
  });

  it('the database refuses a value in the wrong column or a patient fact without expiry', async () => {
    const insert = (data: { expiresAt?: Date; weekdays?: number[]; period?: DayPeriod }) =>
      inTenant((tx) =>
        tx.contactFact.create({
          data: {
            tenantId,
            contactId,
            kind: FactKind.preferredPeriod,
            source: FactSource.patient,
            ...data,
          },
        }),
      );
    await expect(insert({ expiresAt: NOW, weekdays: [1] })).rejects.toThrow();
    await expect(insert({ period: DayPeriod.morning })).rejects.toThrow();
  });
});
