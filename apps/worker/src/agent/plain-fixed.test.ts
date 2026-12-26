import { AgentCopy } from '@app/agent';
import { MessageAuthor, MessageDirection, MessageStatus, MessageType } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { agentWith, conversation, db, scripted, turnOf } from './agent-fixtures.ts';

// H-219: "não consegui abrir" and "mídia indisponível" go once per 24 h, with no introduction.

afterAll(() => db.client.$disconnect());

describe('plain fixed answers (H-219)', () => {
  it.each([
    ['unsupported', AgentCopy.unsupported, MessageType.unsupported],
    ['media unavailable', AgentCopy.mediaUnavailable, MessageType.audio],
  ])('%s: no introduction, then silent for 24 h', async (_name, copy, type) => {
    const scope = await conversation(); // first message: the introduction would normally follow
    const agent = agentWith(scripted([]).model);
    const first = await agent(turnOf(scope, [null], type));
    expect(first?.text).toBe(copy);
    await db.withTenant(scope.tenantId, (tx) =>
      tx.message.create({
        data: {
          tenantId: scope.tenantId,
          channelId: scope.message.channelId,
          conversationId: scope.conversationId,
          type: MessageType.text,
          direction: MessageDirection.outbound,
          author: MessageAuthor.ai,
          text: copy,
          status: MessageStatus.sent,
        },
      }),
    );
    expect(await agent(turnOf(scope, [null], type))).toBeNull();
  });

  it('a contact that never wrote gets no answer to an unknown message type (H-262)', async () => {
    const scope = await conversation();
    await db.withTenant(scope.tenantId, (tx) =>
      tx.message.updateMany({ data: { type: MessageType.unsupported, text: null } }),
    );
    const agent = agentWith(scripted([]).model);
    expect(await agent(turnOf(scope, [null], MessageType.unsupported))).toBeNull();
  });
});
