import { FakeBilling } from '@app/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createTenant,
  freshCpf,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// Owner, 03/12/2026: cancelling a contract before the fee is paid, a legacy trial, and the
// first month never left without its subscription. Fictitious data, fake provider.

const fake = new FakeBilling();
let ctx: TestContext;
const DAY_MS = 86_400_000;
const dayKey = (date: Date) => date.toISOString().slice(0, 10);
const monthAfter = (date: Date) => {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
};

beforeAll(async () => {
  ctx = await startTestApp(undefined, { billing: fake });
});
afterAll(() => ctx.app.close());

describe('other tenants', () => {
  async function another(data: object = {}) {
    const ownerCookie = await signUpVerified(ctx);
    const id = await createTenant(ctx, ownerCookie);
    await ctx.db.client.tenant.update({ where: { id }, data: { document: freshCpf(), ...data } });
    const send = (method: 'POST' | 'DELETE', payload?: object) =>
      ctx.app.inject({
        method,
        url: '/api/billing/subscription',
        headers: { cookie: ownerCookie },
        ...(payload ? { payload } : {}),
      });
    const tenant = () => ctx.db.client.tenant.findUniqueOrThrow({ where: { id } });
    return { send, tenant };
  }

  it('cancelling before the fee is paid removes both installments', async () => {
    const { send, tenant } = await another();
    expect((await send('POST', { plan: 'essencial' })).statusCode).toBe(201);
    const chargeId = (await tenant()).setupFeePaymentId ?? '';
    expect(fake.payments.get(chargeId)?.cents).toBe(24_850);
    const secondId = (await tenant()).setupFeeSecondPaymentId ?? '';
    expect(fake.payments.has(secondId)).toBe(true);
    expect((await send('DELETE')).statusCode).toBe(200);
    expect(fake.payments.has(chargeId)).toBe(false);
    expect(fake.payments.has(secondId)).toBe(false);
    const after = await tenant();
    expect(after).toMatchObject({
      status: 'setup',
      setupFee: 'due',
      setupFeePaymentId: null,
      setupFeeSecondPaymentId: null,
      billingInvoiceUrl: null,
    });
  });

  it('honours a legacy trial: no fee, first month when the trial ends', async () => {
    const trialEndsAt = new Date(Date.now() + 10 * DAY_MS);
    const { send, tenant } = await another({ status: 'trial', trialEndsAt, setupFee: 'waived' });
    expect((await send('POST', { plan: 'essencial' })).statusCode).toBe(201);
    const after = await tenant();
    expect(after).toMatchObject({ status: 'trial', setupFeePaymentId: null });
    const month = fake.payments.get(after.firstMonthPaymentId ?? '');
    expect(month).toMatchObject({ cents: 19_700, dueDate: dayKey(trialEndsAt) });
    const subscription = fake.subscriptions.get(after.billingSubscriptionId ?? '');
    expect(subscription?.nextDueDate).toBe(dayKey(monthAfter(trialEndsAt)));
  });

  it('a double click charges once', async () => {
    const { send, tenant } = await another({ setupFee: 'waived' });
    const before = fake.subscriptions.size;
    const twice = await Promise.all([
      send('POST', { plan: 'essencial' }),
      send('POST', { plan: 'essencial' }),
    ]);
    expect(twice.map(({ statusCode }) => statusCode).sort((a, b) => a - b)).toEqual([201, 409]);
    expect(fake.subscriptions.size).toBe(before + 1);
    expect(fake.subscriptions.has((await tenant()).billingSubscriptionId ?? '')).toBe(true);
  });

  it('a subscription we could not save is cancelled at the provider', async () => {
    const { send, tenant } = await another({ setupFee: 'waived' });
    const taken = await another({ setupFee: 'waived' });
    await taken.send('POST', { plan: 'essencial' });
    const id = (await taken.tenant()).billingSubscriptionId ?? '';
    const cancelled = vi.spyOn(fake, 'cancelSubscription').mockResolvedValue();
    const cancelledCharge = vi.spyOn(fake, 'cancelCharge');
    // The id is unique in the database: saving another tenant's fails.
    vi.spyOn(fake, 'createSubscription').mockResolvedValueOnce({
      id,
      active: true,
      nextDueDate: '2027-02-01',
      customerId: 'cus',
      cents: 0,
    });
    expect((await send('POST', { plan: 'essencial' })).statusCode).toBeGreaterThanOrEqual(500);
    expect(cancelled).toHaveBeenCalledExactlyOnceWith(id);
    expect(cancelledCharge).toHaveBeenCalledOnce();
    vi.restoreAllMocks();
    expect((await tenant()).billingSubscriptionId).toBeNull();
  });

  it('never leaves a first month without its subscription', async () => {
    const { send, tenant } = await another({ setupFee: 'waived' });
    const cancelled = vi.spyOn(fake, 'cancelCharge');
    const failing = vi
      .spyOn(fake, 'createSubscription')
      .mockRejectedValueOnce(new Error('provedor fora do ar (teste)'));
    expect((await send('POST', { plan: 'essencial' })).statusCode).toBe(502);
    expect(cancelled).toHaveBeenCalledOnce();
    failing.mockRestore();
    cancelled.mockRestore();
    expect(await tenant()).toMatchObject({
      firstMonthPaymentId: null,
      billingSubscriptionId: null,
    });
  });
});
