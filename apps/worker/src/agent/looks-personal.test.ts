import { Autonomy, MessageAuthor, notePersonalSuggestion } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { agentWith, conversation, db, scripted, turnOf } from './agent-fixtures.ts';

// H-270: a friend, a supplier or a robot is answered as always, and the professional is asked.

const INVITE = 'Bora pegar uma praia amanhã?';
const REPLY = 'Como posso ajudar?';
const OUTSIDE = { outside: 0.9 };
const START = new Date('2026-12-01T12:00:00Z');
const HOUR_MS = 3_600_000;
type Scope = Awaited<ReturnType<typeof conversation>>;

async function said(options: Parameters<typeof conversation>[0] = {}): Promise<Scope> {
  const scope = await conversation(options);
  await db.withTenant(scope.tenantId, (tx) =>
    tx.message.updateMany({
      where: { conversationId: scope.conversationId, author: MessageAuthor.patient },
      data: { text: INVITE },
    }),
  );
  return scope;
}

/** Whether the professional is asked; the reply itself always goes out. */
async function suggested(scope: Scope, judge?: Record<string, number>): Promise<boolean> {
  const agent = agentWith(scripted([{ text: REPLY }]).model, { judge });
  const reply = await agent(turnOf(scope, [INVITE]));
  expect(reply?.text).toContain(REPLY);
  return reply?.looksPersonal === true;
}

afterAll(() => db.client.$disconnect());

describe('looks like a personal contact (H-270)', () => {
  it('a friend, or a clinic where the professional is the client', async () => {
    expect(await suggested(await said(), OUTSIDE)).toBe(true);
    expect(await suggested(await said(), { professionalIsClient: 0.9 })).toBe(true);
  });

  it('never in doubt or with Jev down', async () => {
    expect(await suggested(await said(), { outside: 0.25 })).toBe(false);
    expect(await suggested(await said())).toBe(false);
  });

  it('only once per conversation', async () => {
    const scope = await said();
    await db.withTenant(scope.tenantId, (tx) => notePersonalSuggestion(tx, scope));
    expect(await suggested(scope, OUTSIDE)).toBe(false);
  });

  it('never while each reply waits for approval', async () => {
    expect(await suggested(await said({ autonomy: Autonomy.approve }), OUTSIDE)).toBe(false);
  });

  it('never for someone with a visit on file', async () => {
    const scope = await said();
    await visit(scope);
    expect(await suggested(scope, OUTSIDE)).toBe(false);
  });
});

const visit = ({ tenantId, conversationId }: Scope) =>
  db.withTenant(tenantId, async (tx) => {
    const { contactId } = await tx.conversation.findUniqueOrThrow({
      where: { id: conversationId },
    });
    const professional = await tx.professional.findFirstOrThrow();
    const service = await tx.service.findFirstOrThrow();
    await tx.appointment.create({
      data: {
        tenantId,
        contactId,
        professionalId: professional.id,
        serviceId: service.id,
        startsAt: START,
        endsAt: new Date(START.getTime() + HOUR_MS),
        createdBy: 'human',
      },
    });
  });
