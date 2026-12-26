import { randomUUID } from 'node:crypto';
import { createDb, TenantStatus, type Autonomy } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { sweepPlanEnds } from './plan-end.ts';

// H-169: a courtesy plan holds until its end date; then the account is restricted (no charge).

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-06-01T12:00:00Z');
const DAY = 86_400_000;

const tenantWith = (data: {
  planEndsAt?: Date | null;
  billingSubscriptionId?: string | null;
  autonomy?: Autonomy;
}) =>
  db.client.tenant.create({
    data: {
      name: 'Teste (fictício)',
      slug: `plan-end-${randomUUID()}`,
      status: TenantStatus.active,
      ...data,
    },
  });
const load = (id: string) => db.client.tenant.findUniqueOrThrow({ where: { id } });
const sweep = (id: string) => sweepPlanEnds({ db, now: NOW, onlyTenantId: id });

describe('sweepPlanEnds', () => {
  it('restricts a courtesy account whose end date passed, once', async () => {
    const tenant = await tenantWith({
      planEndsAt: new Date(NOW.getTime() - DAY),
      autonomy: 'auto',
    });
    expect(await sweep(tenant.id)).toBe(1);
    expect(await load(tenant.id)).toMatchObject({
      status: TenantStatus.restricted,
      autonomy: 'auto', // H-242: kept for the renewal
    });
    expect(await sweep(tenant.id)).toBe(0);
  });

  it('leaves a plan that still holds, one without end date and a subscribed one', async () => {
    const holding = await tenantWith({ planEndsAt: new Date(NOW.getTime() + DAY) });
    const open = await tenantWith({});
    const paid = await tenantWith({
      planEndsAt: new Date(NOW.getTime() - DAY),
      billingSubscriptionId: `sub_${randomUUID()}`,
    });
    for (const t of [holding, open, paid]) {
      expect(await sweep(t.id)).toBe(0);
      expect((await load(t.id)).status).toBe(TenantStatus.active);
    }
  });
});
