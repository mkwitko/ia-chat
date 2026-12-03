import { BillingError, FakeBilling } from '@app/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createTenant,
  freshCpf,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-67: each Clínica professional beyond the two included adds R$ 147 to the Asaas subscription,
// from the next invoice (no proration), both ways.

const fake = new FakeBilling();
let ctx: TestContext;
let cookie: string;
let tenantId: string;
let subscriptionId = '';
const BAD_GATEWAY = 502;

beforeAll(async () => {
  ctx = await startTestApp(undefined, { billing: fake });
  cookie = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, cookie);
  // Fee settled: choosing the plan charges the first month and starts the subscription at once.
  await ctx.db.client.tenant.update({ where: { id: tenantId }, data: { setupFee: 'waived' } });
  // Signing up already made the first professional; the team reaches three.
  await ctx.db.withTenant(tenantId, async (tx) => {
    while ((await tx.professional.count()) < 3)
      await tx.professional.create({ data: { tenantId, name: 'Profissional (fictício)' } });
  });
});
afterAll(() => ctx.app.close());

const call = (method: 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) =>
  ctx.app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) });

const cents = () => fake.subscriptions.get(subscriptionId)?.cents;
const count = () => ctx.db.withTenant(tenantId, (tx) => tx.professional.count());

describe('Clínica extra professionals', () => {
  it('subscribing with three professionals prices the third in the subscription and the first month', async () => {
    expect((await call('PUT', '/api/billing/document', { document: freshCpf() })).statusCode).toBe(
      200,
    );
    expect((await call('POST', '/api/billing/subscription', { plan: 'clinica' })).statusCode).toBe(
      201,
    );
    const tenant = await ctx.db.client.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    subscriptionId = tenant.billingSubscriptionId ?? '';
    expect(cents()).toBe(84_400);
    expect(fake.charges[0]?.cents).toBe(84_400);
  });

  it('refuses a plan with one professional while the team has three', async () => {
    const response = await call('PUT', '/api/billing/plan', { plan: 'pro' });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ error: 'plan_limit' });
    expect(cents()).toBe(84_400);
  });

  it('adding a fourth raises the subscription; removing it lowers it back', async () => {
    const added = await call('POST', '/api/professionals', { name: 'Dr. Quatro (fictício)' });
    expect(added.statusCode).toBe(201);
    expect(cents()).toBe(99_100);
    const { id } = added.json<{ id: string }>();
    expect((await call('DELETE', `/api/professionals/${id}`)).statusCode).toBe(200);
    expect(cents()).toBe(84_400);
  });

  it('the provider refusing the new value leaves no professional behind', async () => {
    const spy = vi
      .spyOn(fake, 'updateSubscriptionValue')
      .mockRejectedValueOnce(new BillingError('down', 500));
    const before = await count();
    const added = await call('POST', '/api/professionals', { name: 'Dr. Cinco (fictício)' });
    expect(added.statusCode).toBe(BAD_GATEWAY);
    expect(await count()).toBe(before);
    expect(cents()).toBe(84_400);
    spy.mockRestore();
  });
});
