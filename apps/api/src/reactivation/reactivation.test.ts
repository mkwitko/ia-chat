import { randomUUID } from 'node:crypto';
import type { ChannelSendTemplate } from '@app/channels';
import { Feature, MS_PER_DAY, ReactivationTemplate } from '@app/core';
import {
  AppointmentStatus,
  ConsentCategory,
  ConsentKind,
  ConsentSource,
  ConversationControl,
  Plan,
  type Tx,
} from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';

// H-57: the review list and the send. Fictitious clients; the template sender is a fake.

const PATH = '/api/reactivation';
const OLD_VISIT_DAYS = 120;
const RECENT_VISIT_DAYS = 30;
const HOUR_MS = 3_600_000;
const MARKETING_IN = { category: ConsentCategory.marketing, kind: ConsentKind.opt_in };
const ALL_OUT = { category: ConsentCategory.all, kind: ConsentKind.opt_out };

interface Call {
  template: string;
  vars: readonly string[];
}
let calls: Call[] = [];
let failNext = false;
const sendTemplate: ChannelSendTemplate = (_tx, { template, vars }) => {
  if (failNext) return Promise.reject(new Error('template not approved'));
  calls.push({ template: template.name, vars });
  return Promise.resolve({ providerMessageId: `wamid.${randomUUID()}` });
};

let ctx: TestContext;
let owner: string;
let tenantId: string;
let serviceId: string;
let channelId: string;

beforeAll(async () => {
  ctx = await startTestApp(undefined, { sendTemplate });
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  await ctx.db.client.tenant.update({ where: { id: tenantId }, data: { plan: Plan.pro } });
  await ctx.db.withTenant(tenantId, async (tx) => {
    serviceId = (
      await tx.service.create({
        data: { tenantId, name: 'Sessão', durationMinutes: 30, priceCents: 10_000 },
      })
    ).id;
    channelId = (await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } })).id;
  });
});
afterAll(() => ctx.app.close());

interface Extra {
  payload?: object;
  cookie?: string;
}
const call = (method: 'GET' | 'POST' | 'PUT', url: string, extra: Extra = {}) =>
  ctx.app.inject({
    method,
    url,
    headers: { cookie: extra.cookie ?? owner },
    ...(extra.payload ? { payload: extra.payload } : {}),
  });

const agoDays = (days: number) => new Date(Date.now() - days * MS_PER_DAY);

interface Setup {
  visitDaysAgo?: number | null;
  marketing?: boolean;
  optOut?: boolean;
  futureBooking?: boolean;
  control?: ConversationControl;
}

async function client(setup: Setup = {}): Promise<string> {
  const { visitDaysAgo = OLD_VISIT_DAYS, marketing = true } = setup;
  return ctx.db.withTenant(tenantId, async (tx) => {
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Maria Fictícia' },
    });
    const contactId = contact.id;
    await tx.conversation.create({
      data: {
        tenantId,
        channelId,
        contactId,
        ...(setup.control ? { control: setup.control } : {}),
      },
    });
    if (marketing) await consent(tx, contactId, MARKETING_IN);
    if (setup.optOut) await consent(tx, contactId, ALL_OUT);
    if (visitDaysAgo !== null)
      await appointment(tx, contactId, {
        startsAt: agoDays(visitDaysAgo),
        status: AppointmentStatus.completed,
      });
    if (setup.futureBooking)
      await appointment(tx, contactId, {
        startsAt: agoDays(-5),
        status: AppointmentStatus.scheduled,
      });
    return contactId;
  });
}

const consent = (
  tx: Tx,
  contactId: string,
  event: { category: ConsentCategory; kind: ConsentKind },
) =>
  tx.consentEvent.create({
    data: { tenantId, contactId, ...event, source: ConsentSource.form, actorType: 'contact' },
  });

// One professional per appointment: the agenda forbids overlaps and these dates do not matter.
async function appointment(
  tx: Tx,
  contactId: string,
  { startsAt, status }: { startsAt: Date; status: AppointmentStatus },
) {
  const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
  await tx.appointment.create({
    data: {
      tenantId,
      contactId,
      serviceId,
      professionalId: professional.id,
      startsAt,
      endsAt: new Date(startsAt.getTime() + HOUR_MS),
      status,
    },
  });
}

interface View {
  inactiveDays: number;
  candidates: { id: string; lastVisitAt: string }[];
  unitMilliCents: number;
}
const ids = async () => (await call('GET', PATH)).json<View>().candidates.map((c) => c.id);
const sendTo = async (contactIds: string[]) =>
  (await call('POST', `${PATH}/send`, { payload: { contactIds } })).json<Record<string, number>>();

describe('reactivation list', () => {
  it('offers only who attended long ago, opted in to marketing and has nothing booked', async () => {
    const eligible = await client();
    const excluded = [
      await client({ marketing: false }),
      await client({ optOut: true }),
      await client({ futureBooking: true }),
      await client({ visitDaysAgo: RECENT_VISIT_DAYS }),
      await client({ visitDaysAgo: null }),
    ];
    const listed = await ids();
    expect(listed).toContain(eligible);
    for (const id of excluded) expect(listed).not.toContain(id);
  });

  it('follows the days the owner chose, within limits', async () => {
    const old = await client();
    expect(
      (await call('PUT', `${PATH}/settings`, { payload: { inactiveDays: 10 } })).statusCode,
    ).toBe(400);
    await call('PUT', `${PATH}/settings`, { payload: { inactiveDays: 365 } });
    expect(await ids()).not.toContain(old); // 120 days is not long enough for 365
    await call('PUT', `${PATH}/settings`, { payload: { inactiveDays: 90 } });
    expect(await ids()).toContain(old);
  });
});

describe('reactivation send', () => {
  it('sends one template, records the ledger and never a second time', async () => {
    calls = [];
    const id = await client();
    expect(await sendTo([id, id])).toMatchObject({ sent: 1 });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ template: ReactivationTemplate.name });
    expect(calls[0]?.vars[0]).toBe('Maria');
    expect(await ids()).not.toContain(id);
    expect(await sendTo([id])).toMatchObject({ sent: 0, not_eligible: 1 });
    expect(calls).toHaveLength(1);
    const rows = await ctx.db.withTenant(tenantId, (tx) =>
      tx.reactivationSend.count({ where: { contactId: id } }),
    );
    expect(rows).toBe(1);
  });

  it('goes in the version the professional had approved (H-290)', async () => {
    calls = [];
    const id = await client();
    const baseName = ReactivationTemplate.name;
    const row = await ctx.db.withTenant(tenantId, (tx) =>
      tx.messageTemplateVersion.create({
        data: {
          tenantId,
          baseName,
          version: 2,
          name: `${baseName}_v2`,
          language: 'pt_BR',
          body: 'Aqui é do {{1}}. Vamos marcar, {{2}}?',
          params: ['consultorio', 'nome'],
          source: 'user',
          status: 'approved',
          active: true,
        },
      }),
    );
    expect(await sendTo([id])).toMatchObject({ sent: 1 });
    expect(calls[0]).toMatchObject({ template: row.name });
    expect(calls[0]?.vars[1]).toBe('Maria');
    await ctx.db.withTenant(tenantId, (tx) =>
      tx.messageTemplateVersion.delete({ where: { id: row.id } }),
    );
  });

  it('checks opt-out and consent again at send time', async () => {
    calls = [];
    const stale = await client();
    const never = await client({ marketing: false });
    await ctx.db.withTenant(tenantId, (tx) => consent(tx, stale, ALL_OUT));
    expect(await sendTo([stale, never])).toMatchObject({ sent: 0, not_eligible: 2 });
    expect(calls).toHaveLength(0);
  });

  it('does not send while a person holds the conversation', async () => {
    calls = [];
    const held = await client({ control: ConversationControl.human });
    expect(await sendTo([held])).toMatchObject({ sent: 0, human_control: 1 });
    expect(calls).toHaveLength(0);
  });

  it('says it failed, and records nothing, when the channel or Meta refuses', async () => {
    const id = await client();
    failNext = true;
    expect(await sendTo([id])).toMatchObject({ sent: 0, failed: 1 });
    failNext = false;
    expect(await ids()).toContain(id);
  });

  it('never sends through the QR code connection', async () => {
    calls = [];
    const id = await client();
    await ctx.db.withTenant(tenantId, (tx) =>
      tx.channel.update({ where: { id: channelId }, data: { kind: 'qr_gateway' } }),
    );
    expect(await sendTo([id])).toMatchObject({ sent: 0, channel_blocked: 1 });
    await ctx.db.withTenant(tenantId, (tx) =>
      tx.channel.update({ where: { id: channelId }, data: { kind: 'cloud_api' } }),
    );
    expect(calls).toHaveLength(0);
  });

  it('does not reach another tenant, and is off with the feature', async () => {
    calls = [];
    const id = await client();
    const other = await signUpVerified(ctx);
    await createTenant(ctx, other);
    const response = await call('POST', `${PATH}/send`, {
      payload: { contactIds: [id] },
      cookie: other,
    });
    expect(response.statusCode).toBe(403); // Essencial plan: the feature is outside it
    await ctx.db.withTenant(tenantId, (tx) =>
      tx.featureSetting.create({
        data: { tenantId, feature: Feature.reactivation, enabled: false },
      }),
    );
    expect((await call('GET', PATH)).statusCode).toBe(403);
    expect((await call('POST', `${PATH}/send`, { payload: { contactIds: [id] } })).statusCode).toBe(
      403,
    );
    expect(calls).toHaveLength(0);
  });
});
