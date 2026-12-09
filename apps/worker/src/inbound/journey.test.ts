import { randomUUID } from 'node:crypto';
import { ContentType, InboundKind, type InboundEvent } from '@app/channels';
import { createDb, JourneyEventKind, JourneySource, JourneyStage } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { applyInboundEvents } from './apply.ts';

// JOR-02 (H-126): the inbound path is the journey's patient emitter. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

async function newChannel() {
  const tenant = await db.client.tenant.create({
    data: { name: 'Jornada (fictício)', slug: `jor02-${randomUUID()}` },
  });
  const channel = await db.withTenant(tenant.id, (tx) =>
    tx.channel.create({ data: { tenantId: tenant.id, kind: 'cloud_api' } }),
  );
  return { tenantId: tenant.id, channelId: channel.id };
}

const AT = new Date('2027-01-04T12:00:00Z');
const message = (
  id: string,
  body: string,
  kind: typeof InboundKind.message | typeof InboundKind.ownerEcho = InboundKind.message,
): InboundEvent => ({
  kind,
  providerMessageId: id,
  contact: { bsuid: 'BR.JOR02' },
  at: AT,
  content: { type: ContentType.text, text: body },
});

async function apply(scope: { tenantId: string; channelId: string }, events: InboundEvent[]) {
  await db.withTenant(scope.tenantId, (tx) => applyInboundEvents(tx, { ...scope, events }));
}

const journey = (tenantId: string) =>
  db.withTenant(tenantId, async (tx) => ({
    events: await tx.journeyEvent.findMany({ orderBy: { createdAt: 'asc' } }),
    conversation: await tx.conversation.findFirstOrThrow(),
  }));

describe('inbound journey emitter', () => {
  it('a first message opens the journey; a price question moves it to interest', async () => {
    const scope = await newChannel();
    await apply(scope, [message('wamid.j1', 'oi, bom dia')]);
    let state = await journey(scope.tenantId);
    expect(state.conversation.journeyStage).toBe(JourneyStage.new_contact);
    expect(state.events).toMatchObject([
      { kind: JourneyEventKind.patient_message, source: JourneySource.patient },
    ]);

    await apply(scope, [message('wamid.j2', 'quanto custa a sessão?')]);
    state = await journey(scope.tenantId);
    expect(state.conversation.journeyStage).toBe(JourneyStage.interest);
    expect(state.events.map((e) => e.kind)).toEqual([
      JourneyEventKind.patient_message,
      JourneyEventKind.price_asked,
    ]);
  });

  it('a repeated webhook adds no event; an owner echo adds none', async () => {
    const scope = await newChannel();
    await apply(scope, [message('wamid.j3', 'oi')]);
    await apply(scope, [message('wamid.j3', 'oi')]);
    await apply(scope, [message('wamid.j4', 'qual o valor?', InboundKind.ownerEcho)]);
    const state = await journey(scope.tenantId);
    expect(state.events).toHaveLength(1);
    expect(state.conversation.journeyStage).toBe(JourneyStage.new_contact);
  });
});
