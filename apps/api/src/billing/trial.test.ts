import { FakeBilling } from '@app/core';
import { applyPayment } from '@app/db';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createTenant,
  freshCpf,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-266 (owner, 26/12/2026): 7 free days from "Ligar o assistente", nothing charged; a plan chosen
// meanwhile (or after) charges the fee and the first month together. Fictitious data.

const DAY_MS = 86_400_000;
const TRIAL_MS = 7 * DAY_MS;
const fake = new FakeBilling();
let ctx: TestContext;
let cookie: string;
let tenantId: string;

const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) =>
  ctx.app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) });
const activate = () => call('POST', '/api/billing/activation');
const choose = () => call('POST', '/api/billing/subscription', { plan: 'essencial' });
const row = () => ctx.db.client.tenant.findUniqueOrThrow({ where: { id: tenantId } });
const billing = async () => (await call('GET', '/api/billing')).json<object>();

beforeAll(async () => {
  ctx = await startTestApp(undefined, { billing: fake });
  cookie = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, cookie);
  await ctx.db.withTenant(tenantId, async (tx) => {
    await tx.channel.create({ data: { tenantId, kind: 'cloud_api', status: 'connected' } });
    await tx.service.create({
      data: { tenantId, name: 'Avaliação', durationMinutes: 60, priceCents: 18_000 },
    });
  });
  await call('PUT', '/api/availability', { rules: [{ weekday: 2, start: '07:00', end: '20:00' }] });
});
afterAll(() => ctx.app.close());

const pay = async (id: string | null) => {
  const payment = fake.payments.get(id ?? '');
  if (!payment) throw new Error('no such charge');
  await applyPayment(ctx.db.client, { ...payment, state: 'paid' });
};

describe('the 7 free days (H-266)', () => {
  it('asks for the CPF/CNPJ, then turns on with nothing charged; a second tap changes nothing', async () => {
    expect(await billing()).toMatchObject({ trialAvailable: true, aiAllowed: false });
    expect((await activate()).json()).toEqual({ error: 'document_required' });
    await call('PUT', '/api/billing/document', { document: freshCpf() });
    expect((await activate()).statusCode).toBe(200);
    const started = await row();
    expect(started.status).toBe('trial');
    const left = (started.trialEndsAt?.getTime() ?? 0) - Date.now();
    expect(Math.abs(left - TRIAL_MS)).toBeLessThan(DAY_MS);
    expect(fake.charges).toHaveLength(0);
    expect(await billing()).toMatchObject({ trialAvailable: false, aiAllowed: true });
    await activate();
    expect((await row()).trialEndsAt).toEqual(started.trialEndsAt);
  });

  it('a failed first month leaves no fee behind, so the client can choose again', async () => {
    const failing = vi.spyOn(fake, 'createSubscription').mockRejectedValueOnce(new Error('asaas'));
    expect((await choose()).statusCode).toBeGreaterThanOrEqual(500);
    failing.mockRestore();
    expect(await row()).toMatchObject({ setupFeePaymentId: null, billingSubscriptionId: null });
  });

  it('a plan chosen meanwhile is due when the free days end, and both payments turn it on', async () => {
    expect((await choose()).statusCode).toBe(201);
    const chosen = await row();
    const end = chosen.trialEndsAt?.toISOString().slice(0, 10);
    expect(fake.payments.get(chosen.setupFeePaymentId ?? '')?.dueDate).toBe(end);
    expect(fake.payments.get(chosen.firstMonthPaymentId ?? '')?.dueDate).toBe(end);
    expect(chosen.status).toBe('trial');
    // Whichever is paid last turns it on: here the month comes first.
    await pay(chosen.firstMonthPaymentId);
    expect((await row()).status).toBe('trial');
    await pay(chosen.setupFeePaymentId);
    expect(await row()).toMatchObject({ status: 'active', setupFee: 'paid' });
  });
});
