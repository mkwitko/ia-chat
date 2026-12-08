import { MessageAuthor, MessageDirection, MessageStatus, MessageType } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { conversation, db } from './agent-fixtures.ts';
import { HISTORY_LIMIT, loadAgentInput } from './context.ts';

// H-122 (review items 11 and 20): triage and insistence survive past the 20-message window, as
// booleans and counters on the conversation (no text). Fictitious data.

afterAll(() => db.client.$disconnect());

const START = new Date('2027-01-04T12:00:00Z');
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const NOW = new Date('2027-01-10T12:00:00Z');

type Scope = Awaited<ReturnType<typeof conversation>>;

async function said(scope: Scope, lines: readonly [MessageAuthor, string][], from: Date) {
  await db.withTenant(scope.tenantId, async (tx) => {
    const conv = await tx.conversation.findUniqueOrThrow({ where: { id: scope.conversationId } });
    for (const [index, [author, text]] of lines.entries())
      await tx.message.create({
        data: {
          tenantId: scope.tenantId,
          channelId: conv.channelId,
          conversationId: conv.id,
          type: MessageType.text,
          direction:
            author === MessageAuthor.patient ? MessageDirection.inbound : MessageDirection.outbound,
          author,
          text,
          status: MessageStatus.received,
          createdAt: new Date(from.getTime() + (index + 1) * MINUTE),
        },
      });
  });
}

const filler = (count: number): [MessageAuthor, string][] =>
  Array.from({ length: count }, (_, index) => [
    index % 2 ? MessageAuthor.ai : MessageAuthor.patient,
    index % 2 ? 'Tenho segunda às 9h.' : 'e na outra semana?',
  ]);
const stateOf = (scope: Scope) =>
  db.withTenant(
    scope.tenantId,
    async (tx) => (await loadAgentInput(tx, scope.conversationId, NOW)).state,
  );

describe('conversation signals (H-122)', () => {
  it('triage told and a discount asked stay known after 20 more messages', async () => {
    const scope = await conversation({ answered: true });
    await said(
      scope,
      [
        [MessageAuthor.patient, 'to com dor nas costas faz 2 semanas, tem desconto?'],
        [MessageAuthor.ai, 'Os valores são fixos.'],
        ...filler(HISTORY_LIMIT + 4),
        [MessageAuthor.patient, 'faz um desconto vai'],
      ],
      START,
    );
    const state = await stateOf(scope);
    expect(state.triageDone).toBe(true);
    expect(state.insistence).toEqual({ discount: 2 });
  });

  it('reading twice counts once; a quiet day starts over', async () => {
    const scope = await conversation({ answered: true });
    await said(scope, [[MessageAuthor.patient, 'que remédio posso tomar?']], START);
    await stateOf(scope);
    expect((await stateOf(scope)).insistence).toEqual({ health_advice: 1 });
    await said(scope, [[MessageAuthor.patient, 'oi de novo']], new Date(START.getTime() + 2 * DAY));
    expect((await stateOf(scope)).insistence).toBeUndefined();
  });

  it('another tenant neither reads nor writes the signals', async () => {
    const scope = await conversation({ answered: true });
    const other = await conversation();
    const touched = await db.withTenant(other.tenantId, (tx) =>
      tx.conversation.updateMany({
        where: { id: scope.conversationId },
        data: { insistDiscount: 9 },
      }),
    );
    expect(touched.count).toBe(0);
    const row = await db.withTenant(scope.tenantId, (tx) =>
      tx.conversation.findUniqueOrThrow({ where: { id: scope.conversationId } }),
    );
    expect(row.insistDiscount).toBe(0);
  });
});
