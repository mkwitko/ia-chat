import { randomUUID } from 'node:crypto';
import {
  ControlReason,
  ConversationControl,
  createDb,
  MessageAuthor,
  notePersonalSuggestion,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sweepEndedPauses } from './resume.ts';
import type { TurnRequest } from './schedule.ts';
import { DeliveryMode, runTurn, TurnOutcome } from './turn.ts';

// H-304: the pause is over and the patient spoke last: the assistant answers by itself.

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

const MINUTE = 60_000;
const ago = (minutes: number) => new Date(NOON.getTime() - minutes * MINUTE);
const QUESTION = 'consigo na sexta de manhã';
let tenantId = '';
let conversationId = '';
let contactId = '';
let channelId = '';
let asked: TurnRequest[] = [];

const inTenant = <T>(work: Parameters<typeof db.withTenant<T>>[1]) => db.withTenant(tenantId, work);
const awaitsAnswer = vi.fn<() => Promise<boolean | undefined>>();
const NOON = new Date();
NOON.setUTCHours(15, 0, 0, 0); // 12:00 in São Paulo
const sweep = (now = NOON) =>
  sweepEndedPauses({
    db,
    now,
    awaitsAnswer,
    alert: vi.fn(),
    schedule: (_tenant, request) => {
      asked.push(request);
      return Promise.resolve();
    },
    onlyTenantId: tenantId,
  });
const say = (author: 'patient' | 'ai' | 'human', text: string, minutes: number) =>
  inTenant((tx) =>
    tx.message.create({
      data: {
        ...{ tenantId, conversationId, channelId, author, text, type: 'text' },
        direction: author === MessageAuthor.patient ? 'inbound' : 'outbound',
        status: author === MessageAuthor.patient ? 'received' : 'sent',
        createdAt: ago(minutes),
      },
    }),
  );
const set = (data: { controlReason?: string; pauseExpiresAt?: Date | null }) =>
  inTenant((tx) => tx.conversation.update({ where: { id: conversationId }, data }));
const current = () =>
  inTenant((tx) => tx.conversation.findUniqueOrThrow({ where: { id: conversationId } }));

beforeEach(async () => {
  asked = [];
  awaitsAnswer.mockReset().mockResolvedValue(true);
  const tenant = await db.client.tenant.create({
    data: {
      ...{ name: 'Pausa (fictício)', slug: `pausa-${randomUUID()}` },
      ...{ status: 'active', autonomy: 'auto' },
    },
  });
  tenantId = tenant.id;
  await inTenant(async (tx) => {
    channelId = (await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } })).id;
    const bsuid = `BR.${randomUUID()}`;
    contactId = (await tx.contact.create({ data: { tenantId, bsuid } })).id;
    const conversation = await tx.conversation.create({
      data: {
        ...{ tenantId, channelId, contactId, lastMessageAt: ago(40) },
        control: ConversationControl.human,
        controlReason: ControlReason.ownerEcho,
        pauseExpiresAt: ago(5),
      },
    });
    conversationId = conversation.id;
  });
  await say('ai', 'Oi, aqui é a Lia.', 60);
  await say('human', 'qual dia fica bom', 45);
});

describe('sweepEndedPauses (H-304)', () => {
  it('gives the conversation back and the turn reads what was waiting, once', async () => {
    await say('patient', 'oi', 42);
    await say('patient', QUESTION, 40);
    expect(await sweep()).toBe(1);
    expect(await current()).toMatchObject({
      control: ConversationControl.ai,
      controlReason: ControlReason.pauseExpired,
    });
    const read: (string | null)[] = [];
    const [request] = asked;
    const outcome = await runTurn(
      db,
      { tenantId, conversationId, version: request?.version ?? -1 },
      {
        respond: ({ messages }) => {
          read.push(...messages.map(({ text }) => text));
          const reply = { text: 'Claro', model: 'fake', costMicroUsd: 0n, handoff: false };
          return Promise.resolve({ ...reply, mode: DeliveryMode.send });
        },
        send: () => Promise.resolve({ providerMessageId: `wamid.${randomUUID()}` }),
        clock: {
          now: () => Date.now(),
          sleep: () => Promise.resolve(),
          after: () => () => undefined,
        },
      },
    );
    expect(outcome).toBe(TurnOutcome.sent);
    expect(read).toEqual(['oi', QUESTION]);
    expect(await sweep()).toBe(0);
  });

  it('waits while the pause runs, and forever when the tenant turned the return off', async () => {
    await say('patient', QUESTION, 40);
    await set({ pauseExpiresAt: new Date(NOON.getTime() + MINUTE) });
    expect(await sweep()).toBe(0);
    await set({ pauseExpiresAt: null });
    expect(await sweep()).toBe(0);
  });

  it.each([ControlReason.safety, ControlReason.system, ControlReason.personal])(
    'never comes back by itself from %s',
    async (controlReason) => {
      await say('patient', QUESTION, 40);
      await set({ controlReason });
      expect(await sweep()).toBe(0);
    },
  );

  it('stays quiet when the professional spoke last, on a thank you and after 6 hours', async () => {
    expect(await sweep()).toBe(0);
    await say('patient', 'ok, obrigada!', 40);
    expect(await sweep()).toBe(0);
    await inTenant((tx) => tx.message.deleteMany({ where: { author: { not: 'ai' } } }));
    await inTenant((tx) => tx.message.updateMany({ data: { createdAt: ago(600) } }));
    await say('patient', QUESTION, 60 * 7);
    expect(await sweep()).toBe(0);
  });

  it('leaves alone who looks personal, and who the assistant never answered without a visit', async () => {
    await say('patient', QUESTION, 40);
    await inTenant((tx) => tx.message.deleteMany({ where: { author: 'ai' } }));
    expect(await sweep()).toBe(0);
    await say('ai', 'Oi', 60);
    await inTenant((tx) => notePersonalSuggestion(tx, { tenantId, conversationId }));
    expect(await sweep()).toBe(0);
    expect((await current()).control).toBe(ConversationControl.human);
  });

  it('stays quiet when nothing is asked, judging each message once (H-307)', async () => {
    awaitsAnswer.mockResolvedValue(false);
    await say('patient', 'vou te mandar depois então', 40);
    expect(await sweep()).toBe(0);
    expect(await sweep()).toBe(0);
    expect(awaitsAnswer).toHaveBeenCalledTimes(1);
    expect((await current()).control).toBe(ConversationControl.human);
    awaitsAnswer.mockResolvedValue(true);
    await say('patient', QUESTION, 30);
    expect(await sweep()).toBe(1);
  });

  it('answers only while it is fresh, an hour for a short pause (H-308)', async () => {
    await db.client.tenant.update({ where: { id: tenantId }, data: { resumeAfterMinutes: 30 } });
    await inTenant((tx) => tx.message.updateMany({ data: { createdAt: ago(120) } }));
    await say('patient', QUESTION, 90);
    expect(await sweep()).toBe(0);
    expect(awaitsAnswer).not.toHaveBeenCalled();
    await say('patient', QUESTION, 50);
    expect(await sweep()).toBe(1);
  });

  it('asks again when the judge did not answer, and never comes back at night (H-307)', async () => {
    await say('patient', QUESTION, 40);
    awaitsAnswer.mockResolvedValueOnce(undefined);
    expect(await sweep()).toBe(0);
    const night = new Date(NOON);
    night.setUTCHours(0, 30); // 21:30 of the day before
    await inTenant((tx) =>
      tx.message.updateMany({ data: { createdAt: new Date(night.getTime() - 40 * MINUTE) } }),
    );
    await set({ pauseExpiresAt: new Date(night.getTime() - MINUTE) });
    expect(await sweep(night)).toBe(0);
    expect(awaitsAnswer).toHaveBeenCalledTimes(1);
  });
});
