import { ToolName } from '@app/agent';
import {
  ConversationControl,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
} from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { createToolDb, runTool, toolTenant } from './tool-fixture.ts';

const NAME = 'Carlos Teste';

// H-181 (live run of 09/12, fidelidade-f audio): the contact was already "Carlos" and the model
// saved "Carlos" again at the next turn. The same name writes nothing.

const db = createToolDb();
afterAll(() => db.client.$disconnect());

describe('atualizar_nome_do_contato with the name already on file (H-181)', () => {
  it('writes nothing: a turn a human took over is not even reported', async () => {
    const base = await toolTenant(db);
    await db.withTenant(base.tenantId, async (tx) => {
      const { channelId } = await tx.conversation.findUniqueOrThrow({
        where: { id: base.conversationId },
      });
      await tx.message.create({
        data: {
          tenantId: base.tenantId,
          conversationId: base.conversationId,
          channelId,
          author: MessageAuthor.patient,
          text: `meu nome é ${NAME}`,
          type: MessageType.text,
          direction: MessageDirection.inbound,
          status: MessageStatus.received,
        },
      });
      await tx.contact.update({ where: { id: base.contactId }, data: { name: NAME } });
      // A human took over: any write of this turn is refused with `turn_changed`.
      await tx.conversation.update({
        where: { id: base.conversationId },
        data: { control: ConversationControl.human },
      });
    });
    const same = await runTool(base, { name: ToolName.rename, input: { nome: NAME } });
    expect(same).not.toHaveProperty('erro');
  });
});
