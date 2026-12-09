import { randomUUID } from 'node:crypto';
import { PLANS, PlanId } from '@app/core';
import { Plan as BillingPlan } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readHome } from '../home/home-view.ts';
import { Period } from '../period.ts';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';
import { NOW } from './results-fixtures.ts';
import { readResults } from './results-view.ts';

// VEN-02: the monthly fee next to the recovered money; null for a courtesy account.

let ctx: TestContext;
let paying: string;
let courtesy: string;

beforeAll(async () => {
  ctx = await startTestApp();
  paying = await createTenant(ctx, await signUpVerified(ctx));
  courtesy = await createTenant(ctx, await signUpVerified(ctx));
  await ctx.db.client.tenant.update({
    where: { id: paying },
    data: { plan: BillingPlan.pro, billingSubscriptionId: `sub_${randomUUID()}` },
  });
  await ctx.db.client.tenant.update({ where: { id: courtesy }, data: { plan: BillingPlan.pro } });
});
afterAll(() => ctx.app.close());

const results = (tenantId: string, period: Period) =>
  ctx.db.withTenant(tenantId, (tx) => readResults(tx, { tenantId, period, now: NOW }));
const home = (tenantId: string) =>
  ctx.db.withTenant(tenantId, (tx) => readHome(tx, { tenantId, now: NOW }));

describe('monthly fee beside the recovered money (VEN-02)', () => {
  it('carries the plan price on Início and on the month in Resultados', async () => {
    expect((await home(paying)).recovered.feeCents).toBe(PLANS[PlanId.pro].monthlyCents);
    expect((await results(paying, Period.month)).recoveredMoney?.feeCents).toBe(
      PLANS[PlanId.pro].monthlyCents,
    );
  });

  it('leaves the fee out of periods that are not a month', async () => {
    expect((await results(paying, Period.last90)).recoveredMoney?.feeCents).toBeNull();
  });

  it('hides the comparison for a courtesy account without subscription', async () => {
    expect((await home(courtesy)).recovered.feeCents).toBeNull();
    expect((await results(courtesy, Period.month)).recoveredMoney?.feeCents).toBeNull();
  });
});
