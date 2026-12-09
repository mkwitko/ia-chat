import { randomUUID } from 'node:crypto';
import { FactKind, FactSource } from '@app/core';
import { DayPeriod, recordPatientFacts } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';

// JOR-03 (H-127): the file shows what the client said, with origin and date; the owner removes
// or confirms it; another tenant sees nothing. Fictitious data.

let ctx: TestContext;
let owner: string;
let other: string;
let tenantId: string;

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  other = await signUpVerified(ctx);
  await createTenant(ctx, other);
});
afterAll(() => ctx.app.close());

type Method = 'GET' | 'POST' | 'DELETE';
const call = (method: Method, url: string, cookie = owner) =>
  ctx.app.inject({ method, url, headers: { cookie } });

interface FactView {
  kind: string;
  source: string;
  period: string | null;
  weekdays: number[];
  serviceName: string | null;
}

/** A contact who said: mornings, Mondays and the service "Ajuste". */
const saidContact = () =>
  ctx.db.withTenant(tenantId, async (tx) => {
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Cliente Fictício' },
    });
    const service = await tx.service.create({
      data: { tenantId, name: 'Ajuste', durationMinutes: 30, priceCents: 10_000 },
    });
    await recordPatientFacts(tx, {
      tenantId,
      contactId: contact.id,
      now: new Date(),
      values: [
        { kind: FactKind.preferredPeriod, period: DayPeriod.morning },
        { kind: FactKind.preferredWeekdays, weekdays: [1] },
        { kind: FactKind.serviceInterest, serviceId: service.id },
      ],
    });
    return contact.id;
  });

const factsOf = async (id: string, cookie = owner) => {
  const res = await call('GET', `/api/customers/${id}/facts`, cookie);
  return {
    status: res.statusCode,
    facts: res.statusCode === 200 ? res.json<{ facts: FactView[] }>().facts : [],
  };
};

describe('customer facts (H-127)', () => {
  it('lists what the client said, with origin', async () => {
    const id = await saidContact();
    const { facts } = await factsOf(id);
    expect(facts.map((fact) => [fact.kind, fact.source])).toEqual([
      [FactKind.preferredPeriod, FactSource.patient],
      [FactKind.preferredWeekdays, FactSource.patient],
      [FactKind.serviceInterest, FactSource.patient],
    ]);
    expect(facts[2]?.serviceName).toBe('Ajuste');
  });

  it('removes one fact', async () => {
    const id = await saidContact();
    const res = await call('DELETE', `/api/customers/${id}/facts/${FactKind.serviceInterest}`);
    expect(res.statusCode).toBe(200);
    expect((await factsOf(id)).facts.map((fact) => fact.kind)).not.toContain(
      FactKind.serviceInterest,
    );
  });

  it('confirming the period puts it in the file preferences', async () => {
    const id = await saidContact();
    const res = await call(
      'POST',
      `/api/customers/${id}/facts/${FactKind.preferredPeriod}/confirm`,
    );
    expect(res.statusCode).toBe(200);
    const detail = await call('GET', `/api/customers/${id}`);
    expect(detail.json<{ preferences: { preferredPeriod: string } }>().preferences).toMatchObject({
      preferredPeriod: DayPeriod.morning,
    });
  });

  it('confirming the service makes it the professional’s', async () => {
    const id = await saidContact();
    await call('POST', `/api/customers/${id}/facts/${FactKind.serviceInterest}/confirm`);
    const { facts } = await factsOf(id);
    expect(facts.find((fact) => fact.kind === FactKind.serviceInterest)?.source).toBe(
      FactSource.professional,
    );
  });

  it('refuses a kind outside the list', async () => {
    const id = await saidContact();
    const res = await call('DELETE', `/api/customers/${id}/facts/health_note`);
    expect(res.statusCode).toBe(404);
  });

  it('another tenant sees and changes nothing', async () => {
    const id = await saidContact();
    expect((await factsOf(id, other)).status).toBe(404);
    const removed = await call(
      'DELETE',
      `/api/customers/${id}/facts/${FactKind.preferredPeriod}`,
      other,
    );
    expect(removed.statusCode).toBe(404);
    expect((await factsOf(id)).facts).toHaveLength(3);
  });
});
