import { randomUUID } from 'node:crypto';
import { ContentType, InboundKind } from '@app/channels';
import { ControlReason, ConversationControl, createDb } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { applyInboundEvents } from './apply.ts';

// H-221: a contact the professional marked personal never gets a turn.

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

describe('personal contact (H-221)', () => {
  it('asks for no turn and keeps the conversation with the professional', async () => {
    const tenant = await db.client.tenant.create({
      data: { name: 'Pessoal (fictício)', slug: `personal-${randomUUID()}` },
    });
    const tenantId = tenant.id;
    const channel = await db.withTenant(tenantId, (tx) =>
      tx.channel.create({ data: { tenantId, kind: 'cloud_api' } }),
    );
    const contact = { bsuid: `BR.${randomUUID()}` };
    const say = (text: string) =>
      db.withTenant(tenantId, (tx) =>
        applyInboundEvents(tx, {
          tenantId,
          channelId: channel.id,
          events: [
            {
              kind: InboundKind.message,
              providerMessageId: `wamid.${randomUUID()}`,
              contact,
              at: new Date(),
              content: { type: ContentType.text, text },
            },
          ],
        }),
      );
    expect((await say('oi')).turns).toHaveLength(1);
    await db.withTenant(tenantId, (tx) => tx.contact.updateMany({ data: { personal: true } }));
    expect((await say('e aí, vamos jogar bola?')).turns).toHaveLength(0);
    const conversation = await db.withTenant(tenantId, (tx) => tx.conversation.findFirstOrThrow());
    expect(conversation).toMatchObject({
      control: ConversationControl.human,
      controlReason: ControlReason.personal,
      pauseExpiresAt: null,
    });
  });
});
