import { randomInt, randomUUID } from 'node:crypto';
import { FakeBilling } from '@app/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TurnstileVerifier } from '../waitlist/turnstile.ts';
import {
  createTenant,
  freshCpf,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-74 to H-76: the referral follows the waitlist request into the new account (cadastrou); paying
// the setup fee (never discounted) makes it "ativou"; activation takes the plan's percentage off
// the first month only, and paying that month makes it "assinou". Same CPF/CNPJ holder as the
// referrer earns nothing. Fictitious data.

const SITE = 'https://site.exemplo.test';
const GOOD_TOKEN = 'token-valido';
const WEBHOOK_TOKEN = 'token-de-teste-do-webhook-asaas-123456';
const FEE_INSTALLMENT = 24_850;

const fake = new FakeBilling();
const verify: TurnstileVerifier = (token) => Promise.resolve(token === GOOD_TOKEN);
let ctx: TestContext;
let referrer: string;
let referrerId: string;
let code: string;

/** A valid CNPJ: `root` names the company, `branch` the establishment. */
function cnpj(root: string, branch: string): string {
  const digits = Array.from(root + branch, Number);
  const check = (list: number[]) => {
    const weights = Array.from('6543298765432', Number).slice(13 - list.length);
    const rest = list.reduce((acc, d, i) => acc + d * (weights[i] ?? 0), 0) % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  const first = check(digits);
  return [...digits, first, check([...digits, first])].join('');
}
const ROOT = Array.from({ length: 8 }, () => randomInt(10)).join('');

const as = (cookie: string) => ({
  call: (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
    ctx.app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) }),
});
const tenantRow = (id: string) => ctx.db.client.tenant.findUniqueOrThrow({ where: { id } });
const paid = (id: string | null) =>
  ctx.app.inject({
    method: 'POST',
    url: '/webhooks/asaas',
    headers: { 'asaas-access-token': WEBHOOK_TOKEN },
    payload: {
      id: `evt_${randomUUID()}`,
      event: 'PAYMENT_RECEIVED',
      payment: {
        id,
        customer: 'cus_1',
        subscription: null,
        status: 'RECEIVED',
        dueDate: '2027-03-01',
        value: 1,
      },
    },
  });

/** Asks for an invite with the referrer's code, then opens the account through an invite. */
async function referredAccount(): Promise<{ cookie: string; id: string }> {
  const email = `indicado-${randomUUID()}@exemplo.test`;
  await ctx.app.inject({
    method: 'POST',
    url: '/api/waitlist',
    payload: { token: GOOD_TOKEN, email, ref: code },
    headers: { origin: SITE },
  });
  const cookie = await signUpVerified(ctx, email);
  return { cookie, id: await createTenant(ctx, cookie) };
}

beforeAll(async () => {
  ctx = await startTestApp(undefined, {
    billing: fake,
    env: {
      SITE_ORIGIN: SITE,
      TURNSTILE_SECRET_KEY: 'segredo-de-teste',
      ASAAS_WEBHOOK_TOKEN: WEBHOOK_TOKEN,
    },
    verifyTurnstile: verify,
  });
  referrer = await signUpVerified(ctx);
  referrerId = await createTenant(ctx, referrer);
  code = (await as(referrer).call('GET', '/api/growth/referral')).json<{ code: string }>().code;
  await as(referrer).call('PUT', '/api/billing/document', { document: cnpj(ROOT, '0001') });
});
afterAll(() => ctx.app.close());

describe('referral from sign-up to first payment', () => {
  let referred: { cookie: string; id: string };

  it('links the new account to the referrer: cadastrou', async () => {
    referred = await referredAccount();
    expect(await tenantRow(referred.id)).toMatchObject({
      referredByTenantId: referrerId,
      referralState: 'signed_up',
    });
  });

  it('charges the full setup fee when the plan is chosen, then paying it is ativou', async () => {
    const { call } = as(referred.cookie);
    await call('PUT', '/api/billing/document', { document: freshCpf() });
    expect((await call('POST', '/api/billing/subscription', { plan: 'pro' })).statusCode).toBe(201);
    const row = await tenantRow(referred.id);
    expect(row).toMatchObject({ referralState: 'signed_up', referralPercent: 40 });
    expect(fake.payments.get(row.setupFeePaymentId ?? '')?.cents).toBe(FEE_INSTALLMENT);
    expect(fake.payments.get(row.setupFeeSecondPaymentId ?? '')?.cents).toBe(FEE_INSTALLMENT);
    expect((await paid(row.setupFeePaymentId)).statusCode).toBe(200);
    expect(await tenantRow(referred.id)).toMatchObject({ referralState: 'activated' });
  });

  it('activation takes the plan percentage off the first month only', async () => {
    const { call } = as(referred.cookie);
    await ctx.db.withTenant(referred.id, async (tx) => {
      await tx.channel.create({
        data: { tenantId: referred.id, kind: 'cloud_api', status: 'connected' },
      });
      // H-128: activation also needs a service the patient can see.
      await tx.service.create({
        data: { tenantId: referred.id, name: 'Avaliação', durationMinutes: 60, priceCents: 18_000 },
      });
    });
    await call('PUT', '/api/availability', {
      rules: [{ weekday: 2, start: '07:00', end: '20:00' }],
    });
    expect((await call('POST', '/api/billing/activation')).statusCode).toBe(200);
    const row = await tenantRow(referred.id);
    // 497,00 - 40% = 298,20; the following months are full price.
    expect(fake.payments.get(row.firstMonthPaymentId ?? '')?.cents).toBe(29_820);
    expect(fake.subscriptions.get(row.billingSubscriptionId ?? '')?.cents).toBe(49_700);
  });

  it('the first month paid makes it assinou, and the referrer sees it', async () => {
    const row = await tenantRow(referred.id);
    expect((await paid(row.firstMonthPaymentId)).statusCode).toBe(200);
    expect(await tenantRow(referred.id)).toMatchObject({ referralState: 'subscribed' });
    const view = (await as(referrer).call('GET', '/api/growth/referral')).json<{
      referrals: { name: string; state: string }[];
      credits: { earned: number; applied: number; waiting: number };
      discounts: { plan: string; percent: number }[];
    }>();
    expect(view.referrals).toContainEqual(expect.objectContaining({ state: 'subscribed' }));
    expect(Object.keys(view.referrals[0] ?? {}).sort((a, b) => a.localeCompare(b))).toEqual([
      'name',
      'percent',
      'since',
      'state',
    ]);
    expect(view.credits).toEqual({ earned: 1, applied: 0, waiting: 1 });
    expect(view.discounts.map((d) => d.percent)).toEqual([20, 30, 40, 50]);
  });
});

describe('anti-fraud', () => {
  it('another branch of the referrer company is ineligible and pays full price', async () => {
    const twin = await referredAccount();
    const { call } = as(twin.cookie);
    await call('PUT', '/api/billing/document', { document: cnpj(ROOT, '0002') });
    expect((await call('POST', '/api/billing/subscription', { plan: 'agenda' })).statusCode).toBe(
      201,
    );
    const row = await tenantRow(twin.id);
    expect(row).toMatchObject({ referralState: 'ineligible', referralPercent: null });
    expect(fake.payments.get(row.setupFeePaymentId ?? '')?.cents).toBe(FEE_INSTALLMENT);
  });

  it('a request without a code links nothing', async () => {
    const cookie = await signUpVerified(ctx);
    const id = await createTenant(ctx, cookie);
    expect(await tenantRow(id)).toMatchObject({ referredByTenantId: null, referralState: null });
  });

  it('a business never refers itself (database constraint)', async () => {
    await expect(
      ctx.db.client.tenant.update({
        where: { id: referrerId },
        data: { referredByTenantId: referrerId },
      }),
    ).rejects.toThrow(/tenants_not_self_referred/);
  });
});
