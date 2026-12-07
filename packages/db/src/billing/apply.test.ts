import { randomUUID } from 'node:crypto';
import { PaymentState, type ProviderPayment } from '@app/core';
import { afterAll, describe, expect, it } from 'vitest';
import { applyPayment, createDb } from '../index.ts';

// Overdue is cleared only by an invoice as old as the oldest open one. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

const JANUARY = '2027-01-05';
const FEBRUARY = '2027-02-05';
const OVERDUE_SINCE = new Date(`${JANUARY}T00:00:00Z`);

async function overdueTenant() {
  const subscriptionId = `sub-${randomUUID()}`;
  const tenant = await db.client.tenant.create({
    data: {
      name: 'Atraso (fictício)',
      slug: `apply-${randomUUID()}`,
      status: 'restricted',
      setupFee: 'paid',
      billingSubscriptionId: subscriptionId,
      billingOverdueSince: OVERDUE_SINCE,
    },
  });
  const pay = (dueDate: string) =>
    applyPayment(db.client, {
      id: `pay-${randomUUID()}`,
      customerId: 'cus-x',
      subscriptionId,
      state: PaymentState.paid,
      dueDate,
      cents: 19_700,
      invoiceUrl: null,
    } satisfies ProviderPayment);
  const row = () => db.client.tenant.findUniqueOrThrow({ where: { id: tenant.id } });
  return { pay, row };
}

describe('clearsOverdue', () => {
  it('keeps the tenant overdue when a newer invoice is paid and an older one is open', async () => {
    const { pay, row } = await overdueTenant();
    await pay(FEBRUARY);
    expect(await row()).toMatchObject({ status: 'restricted', billingOverdueSince: OVERDUE_SINCE });
  });

  it('clears it when the oldest overdue invoice is paid', async () => {
    const { pay, row } = await overdueTenant();
    await pay(JANUARY);
    expect(await row()).toMatchObject({ status: 'active', billingOverdueSince: null });
  });
});
