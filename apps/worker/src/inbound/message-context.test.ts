import { randomUUID } from 'node:crypto';
import { ContentType, InboundKind, type InboundEvent } from '@app/channels';
import { createDb, MessageAuthor, MessageDirection, MessageStatus, MessageType } from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadAgentInput } from '../agent/context.ts';
import { realClock } from '../conversation/clock.ts';
import { DeliveryMode, runTurn, TurnOutcome, type TurnDeps } from '../conversation/turn.ts';
import { applyInboundEvents } from './apply.ts';

// H-271: the quoted message, a correction and a deletion, from the webhook event to the history
// the model reads.

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

const contact = { bsuid: `BR.${randomUUID()}` };
const OFFER = 'wamid.oferta';
let tenantId = '';
let channelId = '';
let conversationId = '';

const apply = (...events: InboundEvent[]) =>
  db.withTenant(tenantId, (tx) => applyInboundEvents(tx, { tenantId, channelId, events }));

const says = (
  text: string,
  extra: { id?: string; quotedId?: string; edited?: true } = {},
): InboundEvent => ({
  kind: InboundKind.message,
  providerMessageId: extra.id ?? `wamid.${randomUUID()}`,
  quotedId: extra.quotedId,
  contact,
  at: new Date(),
  content: { type: ContentType.text, text, ...(extra.edited ? { edited: true as const } : {}) },
});

const removed = (id: string): InboundEvent => ({
  kind: InboundKind.deleted,
  providerMessageId: id,
  at: new Date(),
});

const reply = {
  text: 'Oi',
  model: 'fake',
  costMicroUsd: 0n,
  mode: DeliveryMode.send,
  handoff: false,
};

const conversationNow = () =>
  db.withTenant(tenantId, (tx) =>
    tx.conversation.findUniqueOrThrow({ where: { id: conversationId } }),
  );

const history = () =>
  db.withTenant(tenantId, async (tx) =>
    (await loadAgentInput(tx, conversationId, new Date())).history.map((line) => line.content),
  );

beforeEach(async () => {
  const tenant = await db.client.tenant.create({
    data: { name: 'Contexto (fictício)', slug: `ctx-${randomUUID()}` },
  });
  tenantId = tenant.id;
  await db.withTenant(tenantId, async (tx) => {
    await tx.professional.create({ data: { tenantId, name: 'Dra. Exemplo' } });
    channelId = (await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } })).id;
    const { id: contactId } = await tx.contact.create({ data: { tenantId, ...contact } });
    const conversation = await tx.conversation.create({ data: { tenantId, channelId, contactId } });
    conversationId = conversation.id;
    await tx.message.create({
      data: {
        ...{ tenantId, channelId, conversationId, providerMessageId: OFFER },
        direction: MessageDirection.outbound,
        author: MessageAuthor.human,
        type: MessageType.text,
        status: MessageStatus.sent,
        text: '16h você\nconsegue?',
      },
    });
  });
});

describe('what WhatsApp says about a message (H-271)', () => {
  it('shows the model which message the person answers', async () => {
    await apply(says('não consigo', { quotedId: OFFER }));
    expect((await history()).at(-1)).toBe(
      '[respondendo à mensagem do profissional: "16h você consegue?"] não consigo',
    );
  });

  it('says nothing about a quoted message it does not have', async () => {
    await apply(says('esse', { quotedId: 'wamid.antiga' }));
    expect((await history()).at(-1)).toBe('esse');
  });

  it('marks a corrected text', async () => {
    await apply(says('quarta às 12h'));
    await apply(says('terça às 18h', { edited: true }));
    expect((await history()).at(-1)).toBe(
      '[corrigiu uma mensagem anterior; vale este texto] terça às 18h',
    );
  });

  it('stops reading a deleted message, and answers nothing when it was all she wrote', async () => {
    await apply(says('mandei errado', { id: 'wamid.errada' }));
    const { turns } = await apply(removed('wamid.errada'));
    expect(await history()).toHaveLength(1);
    const kept = await db.withTenant(tenantId, (tx) =>
      tx.message.findFirstOrThrow({ where: { providerMessageId: 'wamid.errada' } }),
    );
    expect(kept.text).toBe('mandei errado'); // the professional still sees it in the panel
    const version = turns[0]?.version ?? -1;
    let asked = 0;
    const outcome = await runTurn(
      db,
      { tenantId, conversationId, version },
      {
        respond: () => {
          asked += 1;
          return Promise.resolve(reply);
        },
        send: () => Promise.resolve({ providerMessageId: 'wamid.out' }),
      },
    );
    expect([outcome, asked]).toEqual([TurnOutcome.stale, 0]);
    expect((await conversationNow()).pendingSince).toBeNull();
  });

  it('drops the reply being written when a message it read is deleted, and answers the rest', async () => {
    await apply(says('bom dia'));
    const { turns } = await apply(says('mandei errado', { id: 'wamid.errada' }));
    let sent = 0;
    let read: (string | null)[] = [];
    let next: number | undefined;
    const send = () => {
      sent += 1;
      return Promise.resolve({ providerMessageId: `wamid.${randomUUID()}` });
    };
    const clock = { ...realClock, sleep: () => Promise.resolve() };
    const run = (version: number, respond: TurnDeps['respond']) =>
      runTurn(db, { tenantId, conversationId, version }, { respond, send, clock });
    const first = await run(turns[0]?.version ?? -1, async () => {
      next = (await apply(removed('wamid.errada'))).turns[0]?.version;
      return reply;
    });
    expect([first, sent]).toEqual([TurnOutcome.discarded, 0]);
    const second = await run(next ?? -1, (turn) => {
      read = turn.messages.map((message) => message.text);
      return Promise.resolve(reply);
    });
    expect([second, sent, read]).toEqual([TurnOutcome.sent, 1, ['bom dia']]);
  });

  it('asks for no turn when the deleted message was already answered', async () => {
    await apply(says('oi', { id: 'wamid.velha' }));
    await db.withTenant(tenantId, (tx) =>
      tx.conversation.update({ where: { id: conversationId }, data: { pendingSince: null } }),
    );
    expect((await apply(removed('wamid.velha'))).turns).toEqual([]);
  });

  it('forgets a summary that may quote the deleted message, and keeps a later one', async () => {
    const summarize = (summaryUntil: Date) =>
      db.withTenant(tenantId, (tx) =>
        tx.conversation.update({
          where: { id: conversationId },
          data: { summary: 'Pediu quarta.', summaryUntil },
        }),
      );
    await summarize(new Date());
    await apply(says('oi', { id: 'wamid.depois' }));
    await apply(removed('wamid.depois'));
    expect((await conversationNow()).summary).toBe('Pediu quarta.');
    await apply(says('quarta', { id: 'wamid.antes' }));
    await summarize(new Date());
    await apply(removed('wamid.antes'));
    expect(await conversationNow()).toMatchObject({ summary: null, summaryUntil: null });
  });
});
