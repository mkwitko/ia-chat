import { randomUUID } from 'node:crypto';
import { ContentType, InboundKind, type InboundEvent } from '@app/channels';
import { createDb, MessageAuthor, MessageDirection, MessageStatus, MessageType } from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadAgentInput } from '../agent/context.ts';
import { DeliveryMode, runTurn, TurnOutcome } from '../conversation/turn.ts';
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
    const { turns } = await apply(says('mandei errado', { id: 'wamid.errada' }));
    await apply({ kind: InboundKind.deleted, providerMessageId: 'wamid.errada', at: new Date() });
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
          return Promise.resolve({
            text: 'Oi',
            model: 'fake',
            costMicroUsd: 0n,
            mode: DeliveryMode.send,
            handoff: false,
          });
        },
        send: () => Promise.resolve({ providerMessageId: 'wamid.out' }),
      },
    );
    expect([outcome, asked]).toEqual([TurnOutcome.stale, 0]);
    const stored = await db.withTenant(tenantId, (tx) =>
      tx.conversation.findUniqueOrThrow({ where: { id: conversationId } }),
    );
    expect(stored.pendingSince).toBeNull();
  });
});
