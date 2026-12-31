import { VisitNotice } from '@app/agent';
import { randomUUID } from 'node:crypto';
import { ContentType, InboundKind } from '@app/channels';
import {
  ActorType,
  ControlReason,
  ConversationControl,
  createDb,
  HandoffReason,
  setControl,
  upsetNotedSince,
} from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { applyInboundEvents } from '../inbound/apply.ts';
import { NotifyReason } from '../notify/reasons.ts';
import { createFakeClock } from './clock.ts';
import { remindersOf } from './reminder-job.ts';
import { DeliveryMode, ReminderKind, runTurn, type TurnDeps, type TurnReply } from './turn.ts';

// E-16: the professional is told (after the commit) when the assistant hands off, answers an
// emergency or leaves a draft; a discarded turn tells nothing.

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

async function pendingTurn() {
  const tenant = await db.client.tenant.create({
    data: { name: 'Aviso (fictício)', slug: `ntf-${randomUUID()}` },
  });
  const tenantId = tenant.id;
  const channel = await db.withTenant(tenantId, (tx) =>
    tx.channel.create({ data: { tenantId, kind: 'cloud_api' } }),
  );
  const { turns } = await db.withTenant(tenantId, (tx) =>
    applyInboundEvents(tx, {
      tenantId,
      channelId: channel.id,
      events: [
        {
          kind: InboundKind.message,
          providerMessageId: `wamid.${randomUUID()}`,
          contact: { bsuid: `BR.${randomUUID()}` },
          at: new Date(),
          content: { type: ContentType.text, text: 'oi' },
        },
      ],
    }),
  );
  const [request] = turns;
  if (!request) throw new Error('no turn');
  return { tenantId, request };
}

const reply = (change: Partial<TurnReply>): TurnReply => ({
  text: 'resposta',
  model: 'fake',
  costMicroUsd: 0n,
  mode: DeliveryMode.send,
  handoff: false,
  ...change,
});

function harness(answer: TurnReply, during: () => Promise<unknown> = () => Promise.resolve()) {
  const clock = createFakeClock(Date.parse('2027-01-04T12:00:00Z'));
  const notified: NotifyReason[] = [];
  const reminders: ReminderKind[] = [];
  const deps: TurnDeps = {
    respond: async () => {
      await during();
      return answer;
    },
    send: () => Promise.resolve({ providerMessageId: `wamid.out.${randomUUID()}` }),
    notify: ({ reason }) => notified.push(reason),
    scheduleReminder: ({ kind }) => {
      reminders.push(kind);
      return Promise.resolve();
    },
    clock,
  };
  return { deps, clock, notified, reminders };
}

const POLL_MS = 10;
const PACING_STEP_MS = 1000;

type During = (tenantId: string, id: string) => Promise<unknown>;

async function run(answer: TurnReply, during: During = () => Promise.resolve()) {
  const { tenantId, request } = await pendingTurn();
  const { conversationId } = request;
  const h = harness(answer, () => during(tenantId, conversationId));
  const state = { done: false };
  const running = runTurn(db, { tenantId, ...request }, h.deps).finally(() => {
    state.done = true;
  });
  // The fake clock only moves when told: small steps, so the 45 s abort never fires first.
  while (!state.done) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    await h.clock.advance(PACING_STEP_MS);
  }
  await running;
  return { notified: h.notified, reminders: h.reminders, tenantId, conversationId };
}

describe('notifying the professional', () => {
  it('an emergency answer notifies as urgency and schedules the handoff reminder', async () => {
    const { notified, reminders } = await run(reply({ handoff: true, urgent: true }));
    expect(notified).toEqual([NotifyReason.urgency]);
    expect(reminders).toEqual([ReminderKind.handoff]);
  });

  it('a likely personal contact is suggested once, without a reminder (H-270)', async () => {
    const { notified, reminders } = await run(reply({ looksPersonal: true }));
    expect(notified).toEqual([NotifyReason.looksPersonal]);
    expect(reminders).toEqual([]);
  });

  it('an unhappy client is told without a reminder and shown in the conversation (H-299)', async () => {
    const { notified, reminders, tenantId, conversationId } = await run(reply({ upset: true }));
    expect(notified).toEqual([NotifyReason.clientUpset]);
    expect(reminders).toEqual([]);
    const since = new Date(0);
    expect(await db.withTenant(tenantId, (tx) => upsetNotedSince(tx, conversationId, since))).toBe(
      true,
    );
  });

  it('who arrived, moved late or is not coming: told, no reminder (H-301)', async () => {
    const { moved, absent, arrived } = VisitNotice;
    for (const visitNotice of [moved, absent, arrived]) {
      const { notified, reminders } = await run(reply({ visitNotice }));
      expect(notified).toEqual([visitNotice]);
      expect(reminders).toEqual([]);
    }
  });

  it('who rang or is already inside: its own notice, and the reminders (H-302)', async () => {
    const waiting = reply({ handoff: true, visitNotice: VisitNotice.waiting });
    const { notified, reminders } = await run(waiting);
    expect(notified).toEqual([NotifyReason.clientWaiting]);
    expect(reminders).toEqual([ReminderKind.door]);
    expect(remindersOf(ReminderKind.door)).toEqual([
      { delayMs: 180_000, door: true },
      { delayMs: 900_000, door: false },
      { delayMs: 7_200_000, door: false },
    ]);
  });

  it('a handoff of a likely friend asks to mark them, and still reminds (H-301)', async () => {
    const { notified, reminders } = await run(reply({ handoff: true, looksPersonal: true }));
    expect(notified).toEqual([NotifyReason.looksPersonal]);
    expect(reminders).toEqual([ReminderKind.handoff]);
  });

  it('a handoff notifies as handoff', async () => {
    const { notified } = await run(reply({ handoff: true }));
    expect(notified).toEqual([NotifyReason.handoff]);
  });

  it('a draft notifies and schedules the draft reminder', async () => {
    const { notified, reminders } = await run(reply({ mode: DeliveryMode.draft }));
    expect(notified).toEqual([NotifyReason.draftPending]);
    expect(reminders).toEqual([ReminderKind.draft]);
  });

  it('a draft that hands off waits for the approval and keeps the intent on the turn', async () => {
    const { tenantId, conversationId } = await run(
      reply({
        mode: DeliveryMode.draft,
        handoff: true,
        handoffReason: HandoffReason.payment,
      }),
    );
    const { control, turns } = await db.withTenant(tenantId, (tx) =>
      tx.conversation.findUniqueOrThrow({
        where: { id: conversationId },
        select: { control: true, turns: { select: { handoff: true, handoffReason: true } } },
      }),
    );
    expect(control).toBe(ConversationControl.ai);
    expect(turns).toEqual([{ handoff: true, handoffReason: HandoffReason.payment }]);
  });

  it('a plain answer notifies nobody', async () => {
    const { notified } = await run(reply({}));
    expect(notified).toEqual([]);
  });

  it('a discarded turn notifies nobody (the lock refused the answer)', async () => {
    const { notified } = await run(reply({ handoff: true }), (tenantId, conversationId) =>
      db.withTenant(tenantId, (tx) =>
        setControl(tx, {
          tenantId,
          conversationId,
          to: ConversationControl.human,
          reason: ControlReason.dashboard,
          actor: { type: ActorType.system },
        }),
      ),
    );
    expect(notified).toEqual([]);
  });
});
