import { randomUUID } from 'node:crypto';
import { ContentType, InboundKind, type InboundEvent } from '@app/channels';
import { ConversationControl, createDb } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { applyInboundEvents } from './apply.ts';

// H-218: the Business app's automatic greeting must not take the conversation.

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

const GREETING = 'Olá! Obrigado pelo contato.';
const SECOND_MS = 1000;
let clock = Date.parse('2027-02-01T12:00:00Z');

async function setup() {
  const tenant = await db.client.tenant.create({
    data: { name: 'Saudação (fictício)', slug: `greet-${randomUUID()}` },
  });
  const tenantId = tenant.id;
  const channel = await db.withTenant(tenantId, (tx) =>
    tx.channel.create({ data: { tenantId, kind: 'cloud_api' } }),
  );
  const apply = (event: InboundEvent) =>
    db.withTenant(tenantId, (tx) =>
      applyInboundEvents(tx, { tenantId, channelId: channel.id, events: [event] }),
    );
  /** A patient writes and the owner's app echoes `text` after `delayMs`. */
  const exchange = async (text: string, delayMs: number) => {
    const contact = { bsuid: `BR.${randomUUID()}` };
    clock += SECOND_MS * 60;
    const at = new Date(clock);
    await apply({
      kind: InboundKind.message,
      providerMessageId: `wamid.${randomUUID()}`,
      contact,
      at,
      content: { type: ContentType.text, text: 'oi' },
    });
    await apply({
      kind: InboundKind.ownerEcho,
      providerMessageId: `wamid.${randomUUID()}`,
      contact,
      at: new Date(at.getTime() + delayMs),
      content: { type: ContentType.text, text },
    });
    const conversations = await db.withTenant(tenantId, (tx) =>
      tx.conversation.findMany({ orderBy: { createdAt: 'desc' }, take: 1 }),
    );
    return conversations[0]?.control;
  };
  return { exchange };
}

describe('automatic echo (H-218)', () => {
  it('a first-time greeting still takes over; the repeated one does not', async () => {
    const { exchange } = await setup();
    expect(await exchange(GREETING, SECOND_MS)).toBe(ConversationControl.human);
    expect(await exchange(`${GREETING}  `, SECOND_MS)).toBe(ConversationControl.ai);
  });

  it('the same text typed later than 15 s after the patient takes over', async () => {
    const { exchange } = await setup();
    await exchange(GREETING, SECOND_MS);
    expect(await exchange(GREETING, 20 * SECOND_MS)).toBe(ConversationControl.human);
  });

  it('a normal typed reply takes over', async () => {
    const { exchange } = await setup();
    await exchange(GREETING, SECOND_MS);
    expect(await exchange('Oi, aqui é o Rafael.', SECOND_MS)).toBe(ConversationControl.human);
  });
});
