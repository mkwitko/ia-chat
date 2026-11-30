import { FakeBilling } from '@app/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTenant,
  freshCpf,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// E-25: subscribe, change plan, cancel, and the Asaas webhook (idempotent, token-checked).
// Owner decision (30/11/2026): no trial; a setup fee charged once with the first month.

const TOKEN = 'token-de-teste-do-webhook-asaas-123456';
const CPF = freshCpf();

const fake = new FakeBilling();
let ctx: TestContext;
let off: TestContext;
let cookie: string;
let tenantId: string;
let eventSeq = 0;

beforeAll(async () => {
  ctx = await startTestApp(undefined, { billing: fake, env: { ASAAS_WEBHOOK_TOKEN: TOKEN } });
  off = await startTestApp();
  cookie = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, cookie);
  // No trial: a connected WhatsApp leaves the consultório in setup until the first payment.
  await ctx.db.withTenant(tenantId, (tx) =>
    tx.channel.create({ data: { tenantId, kind: 'cloud_api', status: 'connected' } }),
  );
});
afterAll(async () => {
  await ctx.app.close();
  await off.app.close();
});

const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) =>
  ctx.app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) });

const row = () => ctx.db.client.tenant.findUniqueOrThrow({ where: { id: tenantId } });

async function webhook(
  event: string,
  payment: object,
  options: { id?: string; token?: string } = {},
) {
  eventSeq += 1;
  return ctx.app.inject({
    method: 'POST',
    url: '/webhooks/asaas',
    headers: { 'asaas-access-token': options.token ?? TOKEN },
    payload: {
      id: options.id ?? `evt_${tenantId}_${String(eventSeq)}`,
      event,
      payment,
    },
  });
}

const invoice = (status: string, dueDate = '2027-03-01', subscription: string | null = sub()) => ({
  id: subscription ? 'pay_1' : firstChargeId,
  customer: 'cus_1',
  subscription,
  status,
  dueDate,
  value: 197,
  invoiceUrl: 'https://fake.test/i/pay_1',
});
let subscriptionId = '';
let firstChargeId = '';
const sub = () => subscriptionId;
const DAY_MS = 86_400_000;
const dayKey = (date: Date) => date.toISOString().slice(0, 10);

describe('billing off', () => {
  it('answers 503 on writes and reports enabled=false', async () => {
    const cookieOff = await signUpVerified(off);
    await createTenant(off, cookieOff);
    const view = await off.app.inject({
      method: 'GET',
      url: '/api/billing',
      headers: { cookie: cookieOff },
    });
    expect(view.json()).toMatchObject({ enabled: false, subscribed: false });
    const post = await off.app.inject({
      method: 'POST',
      url: '/api/billing/subscription',
      headers: { cookie: cookieOff },
      payload: { plan: 'agenda' },
    });
    expect(post.statusCode).toBe(503);
  });
});

describe('subscription', () => {
  it('needs the CPF/CNPJ first', async () => {
    expect((await call('POST', '/api/billing/subscription', { plan: 'agenda' })).statusCode).toBe(
      400,
    );
    expect((await call('PUT', '/api/billing/document', { document: CPF })).statusCode).toBe(200);
  });

  it('stays in setup with no trial clock even with the WhatsApp connected', async () => {
    expect(await row()).toMatchObject({ status: 'setup', trialEndsAt: null, setupFee: 'due' });
  });

  it('splits the setup fee in two: the first part with the first month (due tomorrow), the second a month later', async () => {
    const response = await call('POST', '/api/billing/subscription', { plan: 'agenda' });
    expect(response.statusCode).toBe(201);
    const tenant = await row();
    subscriptionId = tenant.billingSubscriptionId ?? '';
    firstChargeId = tenant.setupFeePaymentId ?? '';
    expect(tenant).toMatchObject({ plan: 'agenda', status: 'setup', setupFee: 'due' });
    const charge = fake.payments.get(firstChargeId);
    const tomorrow = dayKey(new Date(Date.now() + DAY_MS));
    expect(charge).toMatchObject({
      cents: 24_850 + 29_700,
      dueDate: tomorrow,
      subscriptionId: null,
    });
    expect(fake.subscriptions.get(subscriptionId)?.cents).toBe(29_700);
    const secondMonth = fake.subscriptions.get(subscriptionId)?.nextDueDate;
    expect(secondMonth).not.toBe(tomorrow);
    // The fee's second installment falls due with the second month.
    const second = fake.payments.get(tenant.setupFeeSecondPaymentId ?? '');
    expect(second).toMatchObject({ cents: 24_850, dueDate: secondMonth, subscriptionId: null });
    const view = (await call('GET', '/api/billing')).json<{ invoiceUrl: string }>();
    expect(view).toMatchObject({ subscribed: true, setupFeeCents: 49_700, firstChargeOpen: true });
    expect(view.invoiceUrl).toBe(charge?.invoiceUrl);
    expect(
      (await call('POST', '/api/billing/subscription', { plan: 'essencial' })).statusCode,
    ).toBe(409);
    expect((await call('PUT', '/api/billing/plan', { plan: 'essencial' })).statusCode).toBe(409);
  });

  it('refuses the webhook without the token', async () => {
    expect(
      (await webhook('PAYMENT_RECEIVED', invoice('RECEIVED'), { token: 'x' })).statusCode,
    ).toBe(401);
  });

  it('a later month paid ahead does not turn the assistant on while the fee is open', async () => {
    await webhook('PAYMENT_RECEIVED', invoice('RECEIVED', '2027-02-01'));
    expect(await row()).toMatchObject({ status: 'setup', setupFee: 'due' });
  });

  it('activates when the first charge is paid, once per event id', async () => {
    const id = `evt_first_${tenantId}`;
    const paid = invoice('RECEIVED', '2027-03-01', null);
    expect((await webhook('PAYMENT_RECEIVED', paid, { id })).statusCode).toBe(200);
    expect(await row()).toMatchObject({
      status: 'active',
      setupFee: 'paid',
      billingInvoiceUrl: null,
    });
    await ctx.db.client.tenant.update({ where: { id: tenantId }, data: { status: 'setup' } });
    await webhook('PAYMENT_RECEIVED', paid, { id });
    expect((await row()).status).toBe('setup');
    await webhook('PAYMENT_CONFIRMED', invoice('CONFIRMED'));
    expect((await row()).status).toBe('active');
  });

  it('marks the oldest unpaid invoice as overdue and ignores late news about paid ones', async () => {
    await webhook('PAYMENT_OVERDUE', invoice('OVERDUE', '2027-04-01'));
    expect((await row()).billingOverdueSince?.toISOString()).toBe('2027-04-01T00:00:00.000Z');
    await webhook('PAYMENT_OVERDUE', invoice('OVERDUE', '2027-03-01'));
    expect((await row()).billingOverdueSince?.toISOString()).toBe('2027-04-01T00:00:00.000Z');
    await webhook('PAYMENT_RECEIVED', invoice('RECEIVED', '2027-04-01'));
    expect((await row()).billingOverdueSince).toBeNull();
  });

  it('changes plan, then cancels and keeps working until the paid month ends', async () => {
    expect((await call('PUT', '/api/billing/plan', { plan: 'ouro' })).statusCode).toBe(400);
    // Pro and Clínica are on sale since 30/11/2026.
    expect((await call('PUT', '/api/billing/plan', { plan: 'clinica' })).statusCode).toBe(200);
    expect(fake.subscriptions.get(subscriptionId)?.cents).toBe(69_700);
    expect((await call('PUT', '/api/billing/plan', { plan: 'essencial' })).statusCode).toBe(200);
    expect(fake.subscriptions.get(subscriptionId)?.cents).toBe(19_700);
    expect((await row()).plan).toBe('essencial');
    expect((await call('DELETE', '/api/billing/subscription')).statusCode).toBe(200);
    expect(fake.subscriptions.get(subscriptionId)?.active).toBe(false);
    // The last paid invoice fell due on 2027-04-01: paid through 2027-05-01.
    const after = await row();
    expect(after).toMatchObject({ status: 'active', billingSubscriptionId: null });
    expect(after.billingEndsAt?.toISOString()).toBe('2027-05-01T00:00:00.000Z');
    const view = (await call('GET', '/api/billing')).json<{ endsAt: string }>();
    expect(view.endsAt).toBe('2027-05-01T00:00:00.000Z');
    expect((await call('PUT', '/api/billing/plan', { plan: 'agenda' })).statusCode).toBe(409);
  });
});

describe('setup fee charged once', () => {
  it('a client who already paid it subscribes again without the fee', async () => {
    const charges = fake.charges.length;
    expect((await call('POST', '/api/billing/subscription', { plan: 'agenda' })).statusCode).toBe(
      201,
    );
    expect(fake.charges).toHaveLength(charges);
    expect(await row()).toMatchObject({ setupFee: 'paid', setupFeePaymentId: firstChargeId });
  });
});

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

  it('cancelling before the first payment removes the open first charge', async () => {
    const { send, tenant } = await another();
    expect((await send('POST', { plan: 'essencial' })).statusCode).toBe(201);
    const chargeId = (await tenant()).setupFeePaymentId ?? '';
    expect(fake.payments.get(chargeId)?.cents).toBe(24_850 + 19_700);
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
    });
  });

  it('honours a legacy trial: no fee, first invoice when the trial ends', async () => {
    const trialEndsAt = new Date(Date.now() + 10 * DAY_MS);
    const { send, tenant } = await another({ status: 'trial', trialEndsAt, setupFee: 'waived' });
    const charges = fake.charges.length;
    expect((await send('POST', { plan: 'essencial' })).statusCode).toBe(201);
    const after = await tenant();
    expect(fake.charges).toHaveLength(charges);
    expect(after).toMatchObject({ status: 'trial', setupFeePaymentId: null });
    const subscription = fake.subscriptions.get(after.billingSubscriptionId ?? '');
    expect(subscription?.nextDueDate).toBe(dayKey(trialEndsAt));
  });
});
