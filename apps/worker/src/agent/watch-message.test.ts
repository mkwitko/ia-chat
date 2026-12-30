import { AgentCopy } from '@app/agent';
import { Identity } from '@app/ai';
import { ActorType, Autonomy, CLIENT_UPSET_ACTION } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { agentWith, conversation, db, scripted, turnOf } from './agent-fixtures.ts';

// H-299: an irritated client is answered and the professional is told; who asks for a person gets one.

const SAID = 'já perguntei três vezes, quero falar com alguém';
const REPLY = 'Como posso ajudar?';
const NOTICE = AgentCopy.handoffNotice({
  identity: Identity.assistant,
  assistantName: 'Bia',
  professionalName: 'Ana',
});
// The fixtures answer on 2027-01-04T12:00Z.
const SAME_DAY = new Date('2027-01-04T09:00:00Z');
const DAYS_BEFORE = new Date('2027-01-01T12:00:00Z');
type Scope = Awaited<ReturnType<typeof conversation>>;

async function answered(scope: Scope, judge?: Record<string, number>) {
  const agent = agentWith(scripted([{ text: REPLY }]).model, { judge });
  const reply = await agent(turnOf(scope, [SAID]));
  expect(reply?.text).toContain(REPLY);
  return reply;
}

const noted = async (createdAt: Date): Promise<Scope> => {
  const scope = await conversation();
  const { tenantId, conversationId } = scope;
  await db.withTenant(tenantId, (tx) =>
    tx.auditLog.create({
      data: {
        tenantId,
        actorType: ActorType.assistant,
        action: CLIENT_UPSET_ACTION,
        entity: 'conversation',
        entityId: conversationId,
        createdAt,
      },
    }),
  );
  return scope;
};

afterAll(() => db.client.$disconnect());

describe('what the message shows (H-299)', () => {
  it('irritated: the answer goes out unchanged and the professional is told', async () => {
    const reply = await answered(await conversation(), { upset: 0.9 });
    expect(reply).toMatchObject({ upset: true, handoff: false });
    expect(reply?.text).not.toContain(NOTICE);
  });

  it('told once a day, and again after that', async () => {
    expect((await answered(await noted(SAME_DAY), { upset: 0.9 }))?.upset).toBeUndefined();
    expect((await answered(await noted(DAYS_BEFORE), { upset: 0.9 }))?.upset).toBe(true);
  });

  it('asks for a person: keeps the answer, says so and hands off', async () => {
    const reply = await answered(await conversation(), { wantsHuman: 0.9 });
    expect(reply?.handoff).toBe(true);
    expect(reply?.text.endsWith(NOTICE)).toBe(true);
  });

  it('nothing in doubt, with Jev down, or while each reply waits for approval', async () => {
    const quiet = { wantsHuman: 0.3, upset: 0.3 };
    const sure = { wantsHuman: 0.9, upset: 0.9 };
    const approving = await conversation({ autonomy: Autonomy.approve });
    for (const reply of [
      await answered(await conversation(), quiet),
      await answered(await conversation()),
      await answered(approving, sure),
    ]) {
      expect(reply?.handoff).toBe(false);
      expect(reply?.upset).toBeUndefined();
    }
  });
});
