import { randomUUID } from 'node:crypto';
import { Plan } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { AgendaToolName } from './agenda-tools.ts';
import { agentWith, conversation, db, scripted, turnOf } from './agent-fixtures.ts';
import { conversationTools, type ToolEffects } from './tools.ts';

// H-83: enviar_link_agendamento makes the client's link once and sends the same live link
// again; the link in the reply is always the tool's. Fictitious data, scripted model.

const CONFIG = {
  webOrigin: 'https://app.example',
  key: 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=',
};
const NOW = new Date('2027-01-04T12:00:00Z');
const LINK = /^https:\/\/app\.example\/agendar#[\w.-]+$/;

afterAll(() => db.client.$disconnect());

type Execute = (input: object, options: object) => Promise<unknown>;

async function agendaConversation() {
  const scope = await conversation({ answered: true });
  await db.client.tenant.update({ where: { id: scope.tenantId }, data: { plan: Plan.agenda } });
  return scope;
}

async function sendLink(scope: Awaited<ReturnType<typeof conversation>>, now = NOW) {
  const effects: ToolEffects = { handoff: false };
  const tools = conversationTools(
    {
      ...scope,
      db,
      now,
      turnId: randomUUID(),
      // H-125: the link is an effect, written under the turn guard: the conversation's version.
      turnVersion: 0,
      timezone: 'America/Sao_Paulo',
      effects,
      health: () => Promise.resolve(false),
      bookingLink: CONFIG,
    },
    { plan: Plan.agenda },
  );
  const execute = tools[AgendaToolName.bookingLink]?.execute as Execute | undefined;
  if (!execute) throw new Error('no booking link tool');
  const output = (await execute({}, { toolCallId: 'call', messages: [], context: {} })) as Record<
    string,
    string
  >;
  return { output, effects };
}

describe('enviar_link_agendamento (H-83)', () => {
  it('creates the link once and sends the same live link again', async () => {
    const scope = await agendaConversation();
    const first = await sendLink(scope);
    expect(first.output.link_agendamento).toMatch(LINK);
    expect(first.effects.bookingLink).toBe(first.output.link_agendamento);
    const again = await sendLink(scope);
    expect(again.output.link_agendamento).toBe(first.output.link_agendamento);
    const rows = await db.withTenant(scope.tenantId, (tx) => tx.bookingLink.count());
    expect(rows).toBe(1);
  });

  it('is not offered without the booking link configuration', async () => {
    const scope = await agendaConversation();
    const tools = conversationTools(
      {
        ...scope,
        db,
        now: NOW,
        turnId: randomUUID(),
        // H-125: the link is an effect, written under the turn guard: the conversation's version.
        turnVersion: 0,
        timezone: 'America/Sao_Paulo',
        effects: { handoff: false },
        health: () => Promise.resolve(false),
      },
      { plan: Plan.agenda },
    );
    expect(tools[AgendaToolName.bookingLink]).toBeUndefined();
  });

  it('puts the tool link in the reply even when the model leaves it out', async () => {
    const scope = await agendaConversation();
    const fake = scripted([
      { tool: AgendaToolName.bookingLink, input: {} },
      { text: 'Te mandei o link para escolher o horário que preferir.' },
    ]);
    const reply = await agentWith(fake.model, { judge: { clinical: 0 }, bookingLink: CONFIG })(
      turnOf(scope, ['tem outros horários?']),
    );
    const [url] = await db.withTenant(scope.tenantId, (tx) => tx.bookingLink.findMany());
    expect(url).toBeDefined();
    expect(reply?.text).toMatch(/https:\/\/app\.example\/agendar#\S+$/);
  });

  it('refuses a booking link the model wrote itself', async () => {
    const scope = await agendaConversation();
    const made = 'Escolha aqui: https://app.example/agendar#inventado';
    const fake = scripted([{ text: made }, { text: made }]);
    const reply = await agentWith(fake.model, { judge: { clinical: 0 }, bookingLink: CONFIG })(
      turnOf(scope, ['tem outros horários?']),
    );
    expect(reply?.text).not.toContain('inventado');
    expect(reply?.handoff).toBe(true);
  });
});
