import { MessageAuthor, MessageDirection, MessageStatus, MessageType } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { agentWith, conversation, db, scripted, turnOf } from './agent-fixtures.ts';
import { HISTORY_LIMIT, loadAgentInput, SUMMARY_BATCH } from './context.ts';

// H-186: the summary is extended once a batch of messages has left the 20-message window; until
// then those messages stay in the history, so the model loses nothing. Fictitious data.

afterAll(() => db.client.$disconnect());

const START = new Date('2027-01-04T12:00:00Z');
const MINUTE = 60_000;
const NOW = new Date('2027-01-10T12:00:00Z');
const REPLY = 'Tenho segunda às 9h.';
const SUMMARY = 'Paciente organizando a agenda.';

type Scope = Awaited<ReturnType<typeof conversation>>;

async function withMessages(count: number): Promise<Scope> {
  const scope = await conversation({ answered: true });
  await db.withTenant(scope.tenantId, async (tx) => {
    const channel = await tx.channel.findFirstOrThrow();
    await tx.message.createMany({
      data: Array.from({ length: count }, (_unused, index) => ({
        tenantId: scope.tenantId,
        channelId: channel.id,
        conversationId: scope.conversationId,
        type: MessageType.text,
        direction: index % 2 ? MessageDirection.outbound : MessageDirection.inbound,
        author: index % 2 ? MessageAuthor.ai : MessageAuthor.patient,
        text: `mensagem ${String(index)}`,
        status: MessageStatus.received,
        createdAt: new Date(START.getTime() + index * MINUTE),
      })),
    });
  });
  return scope;
}

const historyOf = (scope: Scope) =>
  db.withTenant(
    scope.tenantId,
    async (tx) => (await loadAgentInput(tx, scope.conversationId, NOW)).history,
  );

async function turnWith(scope: Scope) {
  const fake = scripted([{ text: SUMMARY }, { text: REPLY }]);
  await agentWith(fake.model, { judge: { health: 0 } })(turnOf(scope, ['oi']));
  return db.withTenant(scope.tenantId, (tx) =>
    tx.conversation.findUniqueOrThrow({ where: { id: scope.conversationId } }),
  );
}

describe('summary batch (H-186)', () => {
  it('keeps messages past the window in the history while the batch is not full', async () => {
    const scope = await withMessages(HISTORY_LIMIT + 2);
    expect((await historyOf(scope)).length).toBeGreaterThan(HISTORY_LIMIT);
    const row = await turnWith(scope);
    expect(row.summaryUntil).toBeNull();
  });

  it('summarizes the batch once it is full and the window goes back to 20', async () => {
    const scope = await withMessages(HISTORY_LIMIT + SUMMARY_BATCH);
    const row = await turnWith(scope);
    expect(row.summaryUntil).not.toBeNull();
    expect((await historyOf(scope)).length).toBeLessThanOrEqual(HISTORY_LIMIT + 1);
  });
});
