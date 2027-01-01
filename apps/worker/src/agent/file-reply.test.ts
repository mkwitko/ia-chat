import { randomUUID } from 'node:crypto';
import { AgentCopy } from '@app/agent';
import { MessageType } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { conversation, db } from './agent-fixtures.ts';
import { fileReply } from './file-reply.ts';

// H-308: a picture or a video out of the blue gets no answer; one that is part of a talk or of the
// care does, and so does a PDF.

afterAll(() => db.client.$disconnect());

const HOUR = 3_600_000;
const now = new Date();
const ago = (ms: number) => new Date(now.getTime() - ms);

/** A conversation quiet for three hours, then one file alone. */
async function sent(type: MessageType, mime: string) {
  const scope = await conversation({ answered: true });
  const { tenantId, conversationId, contactId, message } = scope;
  const file = await db.withTenant(tenantId, async (tx) => {
    await tx.message.updateMany({ data: { createdAt: ago(3 * HOUR) } });
    return tx.message.create({
      data: {
        ...{ tenantId, conversationId, channelId: message.channelId, type },
        ...{ direction: 'inbound', author: 'patient', status: 'received' },
        media: { mediaId: 'm1', mime, state: 'stored', attempts: 0 },
      },
    });
  });
  const turn = {
    ...{ tenantId, conversationId, turnId: randomUUID(), version: 0 },
    messages: [{ id: file.id, type, text: null }],
  };
  return { ...scope, reply: () => fileReply(db, turn, { contactId, now }) };
}

describe('a file alone (H-308)', () => {
  it.each([
    [MessageType.image, 'image/jpeg'],
    [MessageType.document, 'video/mp4'],
  ])('%s %s out of the blue: no answer', async (type, mime) => {
    expect(await (await sent(type, mime)).reply()).toBeNull();
  });

  it('a PDF is always answered', async () => {
    const { reply } = await sent(MessageType.document, 'application/pdf');
    expect(await reply()).toMatchObject({ text: AgentCopy.mediaReceived });
  });

  it('a picture in the middle of a talk is answered', async () => {
    const { tenantId, message, reply } = await sent(MessageType.image, 'image/jpeg');
    await db.withTenant(tenantId, (tx) =>
      tx.message.update({ where: { id: message.id }, data: { createdAt: ago(HOUR / 2) } }),
    );
    expect(await reply()).toMatchObject({ text: AgentCopy.mediaReceived });
  });

  it('a picture from who has a visit near is answered', async () => {
    const { tenantId, contactId, reply } = await sent(MessageType.image, 'image/jpeg');
    await db.withTenant(tenantId, async (tx) => {
      const { id: professionalId } = await tx.professional.findFirstOrThrow();
      const { id: serviceId } = await tx.service.findFirstOrThrow();
      await tx.appointment.create({
        data: {
          ...{ tenantId, contactId, professionalId, serviceId, createdBy: 'human' },
          ...{ startsAt: ago(48 * HOUR), endsAt: ago(47 * HOUR) },
        },
      });
    });
    expect(await reply()).toMatchObject({ text: AgentCopy.mediaReceived });
  });
});
