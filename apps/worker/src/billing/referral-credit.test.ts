import { randomUUID } from 'node:crypto';
import { FakeBilling, PaymentState } from '@app/core';
import { createDb, ReferralState } from '@app/db';
import type { Alert } from '@app/observability';
import { afterAll, describe, expect, it } from 'vitest';
import { runBillingDaily } from './daily.ts';

// H-74: the referrer's credit. Granted only after the referred business's first payment
// ("assinou"), one per referred business, one per invoice (never two on the same month; the rest
// wait), put back on after a plan change rewrites the invoice. Fictitious data only.

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-03-15T10:00:00Z');
const MONTHS = ['2027-04-05', '2027-05-05'];
const FULL = 29_700;

async function setup() {
  const fake = new FakeBilling();
  const sub = await fake.createSubscription({
    customerId: 'cus_ficticio',
    cents: FULL,
    firstDueDate: MONTHS[0] ?? '',
    description: 'x',
    tenantId: 'x',
  });
  const second = `pay_${randomUUID()}`;
  const [first] = await fake.listPayments(sub.id);
  if (!first) throw new Error('no invoice');
  fake.payments.set(second, { ...first, id: second, dueDate: MONTHS[1] ?? '' });
  const referrer = await db.client.tenant.create({
    data: {
      name: 'Indicador (fictício)',
      slug: `ref-${randomUUID()}`,
      status: 'active',
      setupFee: 'paid',
      billingSubscriptionId: sub.id,
      billingOverageThrough: new Date('2027-02-01T00:00:00Z'),
    },
  });
  const referred = (state: ReferralState, percent: number) =>
    db.client.tenant.create({
      data: {
        name: 'Indicado (fictício)',
        slug: `ind-${randomUUID()}`,
        referredByTenantId: referrer.id,
        referralState: state,
        referralPercent: percent,
      },
    });
  const run = (alert: Alert = () => undefined) =>
    runBillingDaily({
      db,
      provider: fake,
      now: NOW,
      panelUrl: 'http://app.test',
      alert,
      onlyTenantId: referrer.id,
      email: { send: () => Promise.resolve() },
    });
  const credits = () =>
    db.withTenant(referrer.id, (tx) => tx.referralCredit.findMany({ orderBy: { dueDate: 'asc' } }));
  return { fake, ids: [first.id, second], referred, run, credits };
}

describe('referrer credit', () => {
  it('waits for the referred business first payment', async () => {
    const { fake, ids, referred, run, credits } = await setup();
    await referred(ReferralState.activated, 40);
    expect((await run()).referralCredits).toBe(0);
    expect(await credits()).toEqual([]);
    expect(fake.payments.get(ids[0] ?? '')?.cents).toBe(FULL);
  });

  it('gives the referred plan percentage off one invoice; a second credit waits for the next month', async () => {
    const { fake, ids, referred, run, credits } = await setup();
    await referred(ReferralState.subscribed, 40);
    await referred(ReferralState.subscribed, 20);
    await referred(ReferralState.subscribed, 50);
    expect((await run()).referralCredits).toBe(1);
    // 297,00 - 40% = 178,20 on the April invoice; May untouched.
    expect(fake.payments.get(ids[0] ?? '')?.cents).toBe(17_820);
    expect(fake.payments.get(ids[1] ?? '')?.cents).toBe(FULL);
    await run();
    expect(fake.payments.get(ids[1] ?? '')?.cents).toBe(23_760);
    // No open invoice left: the third credit waits, nothing stacks.
    expect((await run()).referralCredits).toBe(0);
    expect((await credits()).map((c) => [c.percent, c.discountCents])).toEqual([
      [40, 11_880],
      [20, 5_940],
    ]);
  });

  it('never counts an ineligible referral, and never pays twice for one referred business', async () => {
    const { fake, ids, referred, run, credits } = await setup();
    await referred(ReferralState.ineligible, 30);
    await referred(ReferralState.subscribed, 30);
    await run();
    await run();
    expect(await credits()).toHaveLength(1);
    expect(fake.payments.get(ids[1] ?? '')?.cents).toBe(FULL);
  });

  it('puts the discount back when a plan change rewrites the invoice', async () => {
    const { fake, ids, referred, run } = await setup();
    await referred(ReferralState.subscribed, 30);
    await run();
    const id = ids[0] ?? '';
    const invoice = fake.payments.get(id);
    if (!invoice) throw new Error('no invoice');
    fake.payments.set(id, { ...invoice, cents: 49_700 });
    await run();
    expect(fake.payments.get(id)?.cents).toBe(34_790);
  });

  it('a refused update leaves the credit pending, alerts without content and retries next day', async () => {
    const { fake, ids, referred, run, credits } = await setup();
    await referred(ReferralState.subscribed, 30);
    const update = fake.updatePayment.bind(fake);
    fake.updatePayment = () => Promise.reject(new Error('HTTP 500 unknow.error'));
    const alerts: object[] = [];
    expect((await run((...args) => alerts.push(args[1] ?? {}))).referralCredits).toBe(0);
    expect(await credits()).toEqual([]);
    // Only the tenant and a code: nothing of the provider's answer or of any message.
    expect(alerts.map((fields) => Object.keys(fields))).toEqual([['tenantId', 'code']]);
    fake.updatePayment = update;
    expect((await run()).referralCredits).toBe(1);
    expect(fake.payments.get(ids[0] ?? '')?.cents).toBe(20_790);
  });

  it('never touches an invoice that is not pending', async () => {
    const { fake, ids, referred, run, credits } = await setup();
    for (const id of ids) fake.setPaymentState(id, PaymentState.overdue);
    await referred(ReferralState.subscribed, 30);
    expect((await run()).referralCredits).toBe(0);
    expect(await credits()).toEqual([]);
    expect(fake.payments.get(ids[0] ?? '')?.cents).toBe(FULL);
  });
});
