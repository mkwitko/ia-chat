import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Plan as BillingPlan, type Tx } from '@app/db';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';
import { Period } from '../period.ts';
import { readHome } from '../home/home-view.ts';
import { readResults } from './results-view.ts';
import { NOW, seedLeads, utc } from './results-fixtures.ts';

// M-07: every number of the Resultados screen against the reference queries of spec 11
// ("Métricas do piloto") over the same fictitious fixture, with hand-computed expectations.

const PRICE_CENTS = 18_000;
const HOUR = 3_600_000;
let ctx: TestContext;
let tenantA: string;
let tenantB: string;

interface Plan {
  createdAt: Date;
  startsAt: Date;
  createdBy?: 'ai' | 'human';
  status?: 'scheduled' | 'completed' | 'no_show' | 'cancelled';
  updatedAt?: Date;
  from?: number;
}

const PLANS: Plan[] = [
  {
    createdAt: utc(11, 3, 10, 0),
    startsAt: utc(11, 10, 13, 0),
    createdBy: 'ai',
    status: 'completed',
  },
  {
    createdAt: utc(11, 4, 10, 0),
    startsAt: utc(11, 11, 13, 0),
    createdBy: 'ai',
    status: 'no_show',
  },
  { createdAt: utc(11, 5, 10, 0), startsAt: utc(11, 12, 13, 0), status: 'completed' },
  { createdAt: utc(11, 6, 10, 0), startsAt: utc(11, 14, 13, 0) },
  { createdAt: utc(11, 7, 10, 0), startsAt: utc(11, 20, 13, 0) },
  { createdAt: utc(11, 1, 2, 59), startsAt: utc(11, 25, 13, 0) },
  { createdAt: utc(12, 1, 3, 0), startsAt: utc(11, 26, 13, 0) },
  {
    createdAt: utc(10, 1, 10, 0),
    startsAt: utc(11, 16, 13, 0),
    status: 'cancelled',
    updatedAt: utc(11, 9, 10, 0),
  },
  { createdAt: utc(11, 9, 10, 0), startsAt: utc(11, 22, 13, 0), from: 7 },
  {
    createdAt: utc(10, 2, 10, 0),
    startsAt: utc(11, 17, 13, 0),
    status: 'cancelled',
    updatedAt: utc(11, 12, 10, 0),
  },
];

async function seedTenant(tenantId: string): Promise<void> {
  await ctx.db.withTenant(tenantId, async (tx) => {
    const [contactId] = await seedLeads(tx, tenantId);
    if (!contactId) throw new Error('fixture has no contact');
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: PRICE_CENTS },
    });
    const ids: string[] = [];
    for (const plan of PLANS) {
      const startsAt = plan.startsAt;
      const row = await tx.appointment.create({
        data: {
          tenantId,
          professionalId: professional.id,
          serviceId: service.id,
          contactId,
          startsAt,
          endsAt: new Date(startsAt.getTime() + HOUR),
          createdAt: plan.createdAt,
          updatedAt: plan.updatedAt ?? plan.createdAt,
          ...(plan.createdBy ? { createdBy: plan.createdBy } : {}),
          ...(plan.status ? { status: plan.status } : {}),
          ...(plan.from === undefined ? {} : { rescheduledFromId: ids[plan.from] }),
        },
      });
      ids.push(row.id);
    }
  });
}

beforeAll(async () => {
  ctx = await startTestApp();
  tenantA = await createTenant(ctx, await signUpVerified(ctx));
  tenantB = await createTenant(ctx, await signUpVerified(ctx));
  // H-56: the recovered-money report is Pro.
  await ctx.db.client.tenant.updateMany({
    where: { id: { in: [tenantA, tenantB] } },
    data: { plan: BillingPlan.pro },
  });
  await seedTenant(tenantA);
  await seedTenant(tenantB); // identical data: any leak doubles a number
});
afterAll(() => ctx.app.close());

const view = (tenantId: string, period: Period = Period.month, now = NOW) =>
  ctx.db.withTenant(tenantId, (tx) => readResults(tx, { tenantId, period, now }));

/** Spec 11 reference queries, written from the definitions and not from the implementation. */
async function reference(tx: Tx) {
  const start = utc(11, 1, 3, 0);
  const end = utc(12, 1, 3, 0);
  const one = async (rows: Promise<{ n: bigint | number }[]>) => Number((await rows)[0]?.n);
  return {
    newConversations:
      await one(tx.$queryRaw`select count(*) as n from contacts c where c.created_at >= ${start} and c.created_at < ${end}
      and exists (select 1 from messages m join conversations v on v.id = m.conversation_id where v.contact_id = c.id and m.direction = 'inbound' and not m.imported)`),
    withInbound: await one(
      tx.$queryRaw`select count(distinct m.conversation_id) as n from messages m where m.direction = 'inbound' and not m.imported and m.created_at >= ${start} and m.created_at < ${end}`,
    ),
    // Metric 5 (30/11/2026): any hand to the professional, each path written out on its own.
    withYou: await one(tx.$queryRaw`select count(*) as n from conversations c
      where exists (select 1 from messages m where m.conversation_id = c.id and m.direction = 'inbound' and not m.imported and m.created_at >= ${start} and m.created_at < ${end})
      and (c.id::text in (select a.entity_id from audit_log a where a.action = 'conversation.control_changed' and a.after ->> 'control' = 'human' and a.created_at >= ${start} and a.created_at < ${end})
        or (c.control = 'human' and c.control_changed_at >= ${start} and c.control_changed_at < ${end})
        or c.id in (select o.conversation_id from messages o where o.author = 'human' and not o.imported and o.created_at >= ${start} and o.created_at < ${end})
        or c.id in (select t.conversation_id from turns t where t.state = 'sent' and t.draft_text is not null and t.started_at >= ${start} and t.started_at < ${end}))`),
    createdAi: await one(
      tx.$queryRaw`select count(*) as n from appointments where created_at >= ${start} and created_at < ${end} and created_by = 'ai'`,
    ),
    createdHuman: await one(
      tx.$queryRaw`select count(*) as n from appointments where created_at >= ${start} and created_at < ${end} and created_by = 'human'`,
    ),
  };
}

describe('Resultados against the spec 11 reference queries (month of Nov 2026, America/Sao_Paulo)', () => {
  it('matches the hand-computed numbers and the reference queries', async () => {
    const results = await view(tenantA);
    const ref = await ctx.db.withTenant(tenantA, reference);
    expect(results.conversations).toBe(7); // metric 3 base: active conversations
    expect(results.conversations).toBe(ref.withInbound);
    expect(results.newContacts).toBe(6); // metric 3: the manual contact never wrote, the imported one is old
    expect(results.newContacts).toBe(ref.newConversations);
    // metric 5: approved draft, human reply + hand-off, panel takeover, urgency still waiting
    expect(results.escalation).toEqual({ handedOff: 4, total: 7 });
    expect(results.escalation.handedOff).toBe(ref.withYou);
    expect(results.firstResponse).toEqual({ sample: 3, medianSeconds: 180 }); // metric 1
    expect(results.appointments.booked + results.appointments.rescheduled).toBe(
      ref.createdAi + ref.createdHuman + 0,
    ); // metric 6
    expect(results.appointments).toEqual({ booked: 5, rescheduled: 1, cancelled: 1 });
    expect(ref.createdAi).toBe(2);
    expect(results.byOrigin).toEqual(
      expect.arrayContaining([
        { origin: 'whatsapp_direct', count: 5 },
        { origin: 'referral', count: 1 },
      ]),
    );
    // The origin list is the same population as "Contatos novos" (the manual contact never wrote).
    expect(results.byOrigin.reduce((sum, row) => sum + row.count, 0)).toBe(results.newContacts);
    expect(results.referrals).toBe(1); // metric 10
    // H-110: only the contacts that answered "como conheceu" are counted.
    expect(results.byHeardFrom).toEqual([
      { heardFrom: 'google', count: 1 },
      { heardFrom: 'instagram', count: 1 },
    ]);
    expect(results.attendance).toEqual({ attended: 2, noShow: 1, unmarked: 1 });
    // H-62: metric 4 (both AI-answered conversations had the professional), metric 7 (only the
    // first lead booked), metric 2 (nothing pending), metric 15 (no AI usage rows).
    expect(results.resolvedByAssistant).toEqual({ part: 0, total: 2 });
    expect(results.leadConversion).toEqual({ part: 1, total: results.newContacts });
    expect(results.waiting.count).toBe(0);
    expect(results.aiCostCents).toBe(0);
    expect(results.recoveredMoney).toMatchObject({
      count: 1,
      valueCents: PRICE_CENTS,
      afterHours: 0,
    });
    // VEN-03 (H-161): no waitlist offer and no re-engagement message in the fixture.
    expect(results.attribution).toEqual({
      waitlist: { count: 0, valueCents: 0 },
      returned: { count: 0, valueCents: 0 },
    });
  });

  it('gives Início and Resultados one number for "Conversas" (one noun, one number)', async () => {
    const home = await ctx.db.withTenant(tenantA, (tx) =>
      readHome(tx, { tenantId: tenantA, now: NOW }),
    );
    const results = await view(tenantA);
    expect(home.month.conversations).toBe(results.conversations);
    expect(home.month.conversations).toBe(7);
  });

  it('keeps each tenant to its own rows', async () => {
    // Each tenant has its own professionals: compare their counts, not their ids and names.
    const comparable = async (tenantId: string) => {
      const { byProfessional, ...rest } = await view(tenantId);
      return { ...rest, team: byProfessional.map((one) => [one.booked, one.attended, one.noShow]) };
    };
    expect(await comparable(tenantB)).toEqual(await comparable(tenantA));
    expect((await view(tenantA)).conversations).toBe(7);
  });

  it('cuts the month at local midnight, not at UTC midnight', async () => {
    const october = await view(tenantA, Period.lastMonth, utc(11, 15, 15, 0));
    expect(october.range.start.toISOString()).toBe('2026-10-01T03:00:00.000Z');
    expect(october.range.end.toISOString()).toBe('2026-11-01T03:00:00.000Z');
    expect(october.newContacts).toBe(2); // Oct 31 23:59 local plus the Oct 10 contact
    expect((await view(tenantA, Period.month, utc(12, 10, 12, 0))).newContacts).toBe(1);
  });

  it('keeps the denominators apart: no inbound message means no rate base', async () => {
    const quiet = await view(tenantA, Period.month, new Date(Date.UTC(2027, 1, 10, 12)));
    expect(quiet.escalation).toEqual({ handedOff: 0, total: 0 });
    expect(quiet.firstResponse).toEqual({ sample: 0, medianSeconds: null });
    expect(quiet.attendance).toEqual({ attended: 0, noShow: 0, unmarked: 0 });
  });
});
