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
// Owner decisions: no trial, a setup fee charged once (30/11/2026); the fee when choosing a plan,
// the first month when turning the assistant on (03/12/2026).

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
  await ctx.db.withTenant(tenantId, async (tx) => {
    await tx.channel.create({ data: { tenantId, kind: 'cloud_api', status: 'connected' } });
    // H-128: activation also needs a service the patient can see.
    await tx.service.create({
      data: { tenantId, name: 'Avaliação', durationMinutes: 60, priceCents: 18_000 },
    });
  });
  await call('PUT', '/api/availability', { rules: [{ weekday: 2, start: '07:00', end: '20:00' }] });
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
  id: subscription ? 'pay_1' : oneOffId,
  customer: 'cus_1',
  subscription,
  status,
  dueDate,
  value: 197,
  invoiceUrl: 'https://fake.test/i/pay_1',
});
let subscriptionId = '';
let feeChargeId = '';
let oneOffId = '';
const sub = () => subscriptionId;
const DAY_MS = 86_400_000;
const dayKey = (date: Date) => date.toISOString().slice(0, 10);
const tomorrow = () => new Date(Date.now() + DAY_MS);
const monthAfter = (date: Date) => {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
};
const activate = () => call('POST', '/api/billing/activation');
const choose = (plan: string) => call('POST', '/api/billing/subscription', { plan });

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
    expect((await choose('agenda')).statusCode).toBe(400);
    expect((await call('PUT', '/api/billing/document', { document: CPF })).statusCode).toBe(200);
  });

  it('stays in setup with no trial clock even with the WhatsApp connected', async () => {
    expect(await row()).toMatchObject({ status: 'setup', trialEndsAt: null, setupFee: 'due' });
  });

  it('choosing a plan charges only the setup fee: one installment tomorrow, one a month later', async () => {
    expect((await activate()).json()).toEqual({ error: 'plan_required' });
    expect((await choose('agenda')).statusCode).toBe(201);
    const tenant = await row();
    feeChargeId = tenant.setupFeePaymentId ?? '';
    expect(tenant).toMatchObject({ plan: 'agenda', status: 'setup', billingSubscriptionId: null });
    const charge = fake.payments.get(feeChargeId);
    expect(charge).toMatchObject({ cents: 24_850, dueDate: dayKey(tomorrow()) });
    const second = fake.payments.get(tenant.setupFeeSecondPaymentId ?? '');
    expect(second).toMatchObject({ cents: 24_850, dueDate: dayKey(monthAfter(tomorrow())) });
    expect(fake.subscriptions.size).toBe(0);
    const view = (await call('GET', '/api/billing')).json<{ invoiceUrl: string }>();
    expect(view).toMatchObject({
      subscribed: false,
      awaitingActivation: true,
      setupFeeOpen: true,
      firstMonthOpen: false,
      firstMonthCents: 29_700,
    });
    expect(view.invoiceUrl).toBe(charge?.invoiceUrl);
    expect((await choose('pro')).statusCode).toBe(409);
    // Before activation only the plan changes: the fee does not depend on it.
    expect((await call('PUT', '/api/billing/plan', { plan: 'pro' })).statusCode).toBe(200);
    expect((await row()).plan).toBe('pro');
  });

  it('activation waits for the fee', async () => {
    expect((await activate()).json()).toEqual({ error: 'setup_fee_unpaid' });
  });

  it('refuses the webhook without the token', async () => {
    expect(
      (await webhook('PAYMENT_RECEIVED', invoice('RECEIVED'), { token: 'x' })).statusCode,
    ).toBe(401);
  });

  it('the fee paid settles it and keeps the assistant off', async () => {
    oneOffId = feeChargeId;
    await webhook('PAYMENT_RECEIVED', invoice('RECEIVED', dayKey(tomorrow()), null));
    expect(await row()).toMatchObject({
      status: 'setup',
      setupFee: 'paid',
      billingInvoiceUrl: null,
    });
    await webhook('PAYMENT_OVERDUE', invoice('OVERDUE', dayKey(tomorrow()), null));
    expect(await row()).toMatchObject({ billingOverdueSince: null, billingInvoiceUrl: null });
  });

  it('activation charges the first month tomorrow and starts the subscription a month later', async () => {
    expect((await activate()).statusCode).toBe(200);
    const tenant = await row();
    subscriptionId = tenant.billingSubscriptionId ?? '';
    oneOffId = tenant.firstMonthPaymentId ?? '';
    expect(tenant.status).toBe('setup');
    const month = fake.payments.get(oneOffId);
    expect(month).toMatchObject({ cents: 49_700, dueDate: dayKey(tomorrow()) });
    expect(fake.subscriptions.get(subscriptionId)).toMatchObject({
      cents: 49_700,
      nextDueDate: dayKey(monthAfter(tomorrow())),
    });
    const steps = (await call('GET', '/api/onboarding')).json<{ steps: object[] }>().steps;
    expect(steps).toContainEqual({ step: 'activation', status: 'done' });
    const view = (await call('GET', '/api/billing')).json<{ invoiceUrl: string }>();
    expect(view).toMatchObject({ subscribed: true, firstMonthOpen: true });
    expect(view.invoiceUrl).toBe(month?.invoiceUrl);
    expect((await call('PUT', '/api/billing/plan', { plan: 'essencial' })).statusCode).toBe(409);
    const charges = fake.charges.length;
    expect((await activate()).statusCode).toBe(200);
    expect(fake.charges).toHaveLength(charges);
  });

  it('a later month paid ahead does not turn the assistant on while the first month is open', async () => {
    await webhook('PAYMENT_RECEIVED', invoice('RECEIVED', '2027-02-01'));
    expect(await row()).toMatchObject({ status: 'setup' });
  });

  it('turns on when the first month is paid, once per event id', async () => {
    const id = `evt_first_${tenantId}`;
    const paid = invoice('RECEIVED', '2027-03-01', null);
    expect((await webhook('PAYMENT_RECEIVED', paid, { id })).statusCode).toBe(200);
    expect(await row()).toMatchObject({
      status: 'active',
      firstMonthPaymentId: null,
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
  it('a client who already paid it goes straight to the first month, after the paid period', async () => {
    const charges = fake.charges.length;
    expect((await choose('agenda')).statusCode).toBe(201);
    expect(fake.charges).toHaveLength(charges + 1);
    const tenant = await row();
    expect(tenant).toMatchObject({ setupFee: 'paid', setupFeePaymentId: feeChargeId });
    // Paid through 2027-05-01 before cancelling: the first month falls then.
    expect(fake.payments.get(tenant.firstMonthPaymentId ?? '')?.dueDate).toBe('2027-05-01');
    const subscription = fake.subscriptions.get(tenant.billingSubscriptionId ?? '');
    expect(subscription?.nextDueDate).toBe('2027-06-01');
  });
});
