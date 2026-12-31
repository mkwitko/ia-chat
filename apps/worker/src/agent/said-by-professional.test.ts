import { randomUUID } from 'node:crypto';
import { AgendaToolName } from '@app/agent';
import { MessageAuthor, MessageDirection, MessageStatus, MessageType } from '@app/db';
import { afterAll, expect, it } from 'vitest';
import { createToolDb, NEXT_TURN, runTool, toolTenant } from './tool-fixture.ts';

const db = createToolDb();
afterAll(() => db.client.$disconnect());

it('an empty list brings what the professional wrote with a time, and nobody else (H-263)', async () => {
  const base = await toolTenant(db);
  const { tenantId, conversationId } = base;
  const say = (author: MessageAuthor, text: string, daysAgo: number) =>
    db.withTenant(tenantId, async (tx) => {
      const { channelId } = await tx.conversation.findUniqueOrThrow({
        where: { id: conversationId },
      });
      await tx.message.create({
        data: {
          tenantId,
          channelId,
          conversationId,
          author,
          text,
          type: MessageType.text,
          direction: MessageDirection.outbound,
          status: MessageStatus.sent,
          providerMessageId: randomUUID(),
          createdAt: new Date(NEXT_TURN.getTime() - daysAgo * 86_400_000),
        },
      });
    });
  const list = () => runTool(base, { name: AgendaToolName.list, input: {} });
  expect(await list()).not.toHaveProperty('dito_pelo_profissional');
  await say(MessageAuthor.human, 'quinta às 17h, combinado', 1);
  await say(MessageAuthor.human, 'bom dia!', 1);
  await say(MessageAuthor.ai, 'tenho às 9h', 1);
  await say(MessageAuthor.human, 'vem às 8h', 30);
  expect(await list()).toMatchObject({
    dito_pelo_profissional: ['[dito ontem] quinta às 17h, combinado'],
  });
});
