import { randomUUID } from 'node:crypto';
import type { EmailMessage } from '@app/core';
import { createDb, TenantStatus } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import type { Notice } from '../notify/reasons.ts';
import { noticePlanEnds } from './plan-end-notice.ts';
import { sweepPlanEnds } from './plan-end.ts';

// H-183: the owner hears about a courtesy plan ending 7 days before, 1 day before and at the end.

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

const DAY = 86_400_000;
const START = new Date('2027-06-01T12:00:00Z');
const ENDS = new Date(START.getTime() + 10 * DAY);
const at = (days: number) => new Date(ENDS.getTime() + days * DAY);

async function setup(data: { billingSubscriptionId?: string } = {}) {
  const tenant = await db.client.tenant.create({
    data: {
      name: 'Teste (fictício)',
      slug: `plan-notice-${randomUUID()}`,
      status: TenantStatus.active,
      planEndsAt: ENDS,
      ...data,
    },
  });
  const user = await db.client.user.create({
    data: { name: 'Dono', email: `dono-${randomUUID()}@exemplo.test`, emailVerified: true },
  });
  await db.withTenant(tenant.id, (tx) =>
    tx.membership.create({ data: { tenantId: tenant.id, userId: user.id, role: 'owner' } }),
  );
  const mails: EmailMessage[] = [];
  const pushes: Notice[] = [];
  const run = async (now: Date) => {
    await sweepPlanEnds({ db, now, onlyTenantId: tenant.id });
    return noticePlanEnds({
      db,
      now,
      onlyTenantId: tenant.id,
      email: {
        send: (m) => {
          mails.push(m);
          return Promise.resolve();
        },
      },
      deliver: (_tenantId, notice) => {
        pushes.push(notice);
        return Promise.resolve();
      },
      alert: () => undefined,
    });
  };
  return { tenant, mails, pushes, run, email: user.email };
}

describe('noticePlanEnds', () => {
  it('sends the 7-day, 1-day and end notices once each, by e-mail and push', async () => {
    const { mails, pushes, run, email } = await setup();
    expect(await run(at(-8))).toBe(0);
    expect(await run(at(-6))).toBe(1);
    expect(await run(at(-5))).toBe(0);
    expect(await run(at(-0.5))).toBe(1);
    expect(await run(at(-0.4))).toBe(0);
    expect(await run(at(0.1))).toBe(1);
    expect(await run(at(0.2))).toBe(0);
    expect(mails).toHaveLength(3);
    expect(mails.every((m) => m.to === email)).toBe(true);
    expect(pushes.map((p) => p.title)).toHaveLength(3);
    expect(mails[2]?.subject).toBe('Seu plano terminou e o assistente parou de responder');
  });

  it('after a late sweep only the 1-day notice goes, never the week one too', async () => {
    const { mails, run } = await setup();
    expect(await run(at(-0.5))).toBe(1);
    expect(await run(at(-0.4))).toBe(0);
    expect(mails).toHaveLength(1);
  });

  it('granting the plan again clears the markers, so the next end warns again', async () => {
    const { tenant, mails, run } = await setup();
    await run(at(-6));
    await db.client.tenant.update({
      where: { id: tenant.id },
      data: {
        planNoticeWeekSentAt: null,
        planNoticeDaySentAt: null,
        planNoticeEndedSentAt: null,
      },
    });
    expect(await run(at(-5))).toBe(1);
    expect(mails).toHaveLength(2);
  });

  it('leaves a subscribed account and one ended long ago alone', async () => {
    const paid = await setup({ billingSubscriptionId: `sub_${randomUUID()}` });
    expect(await paid.run(at(-6))).toBe(0);
    const old = await setup();
    expect(await old.run(at(30))).toBe(0);
    expect(old.mails).toHaveLength(0);
  });
});
