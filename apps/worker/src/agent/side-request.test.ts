import { randomUUID } from 'node:crypto';
import { AgendaToolName, ToolName } from '@app/agent';
import { AFTER_BOOKING, OPEN_AFTER_BOOKING } from '@app/ai';
import { MessageAuthor, MessageDirection, MessageStatus, MessageType } from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { NOTHING_PENDING, onlyAccepts } from './side-request.ts';
import { createToolDb, MONDAY_9, OFFER_TIME, runTool, toolTenant } from './tool-fixture.ts';

// H-294 (pilot, 30/12/2026): after a booking the assistant invented a pending request out of the
// professional's own words, registered it and paused itself. Fictitious data.

const db = createToolDb();
afterAll(() => db.client.$disconnect());

type Base = Awaited<ReturnType<typeof toolTenant>>;
let base: Base;
beforeEach(async () => {
  base = await toolTenant(db);
});

const { patient, ai, human } = MessageAuthor;
const STEP = 'proximo_passo';
const MINUTE_MS = 60_000;
const OFFER = 'Segunda às 9h está livre; quer que eu marque?';
const PROFESSIONAL: [MessageAuthor, string] = [human, 'Me fala a hora que tento remanejar aqui'];
const PROMISE: [MessageAuthor, string] = [ai, 'Sobre a sala, o profissional responde por aqui.'];

async function say(lines: readonly [MessageAuthor, string][]) {
  const { tenantId, conversationId } = base;
  await db.withTenant(tenantId, async (tx) => {
    const { channelId } = await tx.conversation.findUniqueOrThrow({
      where: { id: conversationId },
    });
    for (const [index, [author, text]] of lines.entries())
      await tx.message.create({
        data: {
          tenantId,
          channelId,
          conversationId,
          author,
          text,
          type: MessageType.text,
          direction: author === patient ? MessageDirection.inbound : MessageDirection.outbound,
          status: author === patient ? MessageStatus.received : MessageStatus.sent,
          createdAt: new Date(OFFER_TIME.getTime() + index * (MINUTE_MS / 10)),
        },
      });
  });
}

/** Offers Monday 9h, plays the conversation, books, then tries to register a question. */
async function bookAndRegister(
  lines: readonly [MessageAuthor, string][],
  { proposeOnly = false, judged }: { proposeOnly?: boolean; judged?: boolean | null } = {},
) {
  const tools = { ...base, openRequest: () => Promise.resolve(judged ?? null) };
  const offer = { servico: 'sessao', a_partir_de: '2027-01-01' };
  await runTool(tools, { name: AgendaToolName.availability, input: offer }, { now: OFFER_TIME });
  await say(lines);
  const options = { turnId: randomUUID(), effects: { handoff: false }, proposeOnly };
  const input = {
    servico: 'Sessão',
    inicio: MONDAY_9,
    nome_paciente: 'Paciente Fictício',
    confirmado: true,
  };
  const booked = await runTool(tools, { name: AgendaToolName.book, input }, options);
  expect(booked).toHaveProperty(proposeOnly ? 'proposta' : 'agendamento');
  const question = { pergunta: 'Pode remanejar o horário?' };
  const registered = await runTool(tools, { name: ToolName.unanswered, input: question }, options);
  const stored = await db.withTenant(base.tenantId, (tx) => tx.knowledgeItem.count());
  return { booked, registered, handoff: options.effects.handoff, stored };
}

describe('the side request after a booking (H-294)', () => {
  it("the professional's own words are no request: nothing registered, no pause", async () => {
    const result = await bookAndRegister([
      PROFESSIONAL,
      [patient, 'Às 9h?'],
      [ai, OFFER],
      [patient, 'Sim'],
    ]);
    expect(result.booked).not.toHaveProperty(STEP);
    expect(result).toMatchObject({ registered: NOTHING_PENDING, handoff: false, stored: 0 });
  });

  it('a request the assistant left for the professional is still passed on (H-98)', async () => {
    const result = await bookAndRegister([PROMISE, [ai, OFFER], [patient, 'Sim']]);
    expect(result.booked).toHaveProperty(STEP, AFTER_BOOKING);
    expect(result).toMatchObject({ handoff: true, stored: 1 });
  });

  it('approve mode carries the open request on the proposal too (H-118)', async () => {
    const lines = [PROMISE, [ai, OFFER], [patient, 'Sim']] satisfies [MessageAuthor, string][];
    expect((await bookAndRegister(lines, { proposeOnly: true })).booked).toHaveProperty(
      STEP,
      AFTER_BOOKING,
    );
  });

  it('a request the professional already answered is closed', async () => {
    const result = await bookAndRegister([
      PROMISE,
      [human, 'Pode sim'],
      [ai, OFFER],
      [patient, 'Sim'],
    ]);
    expect(result.booked).not.toHaveProperty(STEP);
    expect(result).toMatchObject({ handoff: false, stored: 0 });
  });

  it('a question that comes with the acceptance is registered', async () => {
    const result = await bookAndRegister([
      [ai, OFFER],
      [patient, 'Sim. Tem estacionamento?'],
    ]);
    expect(result).toMatchObject({ handoff: true, stored: 1 });
  });
});

describe('the judged request (H-295)', () => {
  it('a comment with the acceptance is no request, whatever the words', async () => {
    const lines = [
      [ai, OFFER],
      [patient, 'Sim, vou direto do trabalho'],
    ] satisfies [MessageAuthor, string][];
    const result = await bookAndRegister(lines, { judged: false });
    expect(result.booked).not.toHaveProperty(STEP);
    expect(result).toMatchObject({ registered: NOTHING_PENDING, handoff: false, stored: 0 });
  });

  it('a request the professional talked past is still open', async () => {
    const lines = [
      PROMISE,
      [human, 'Que bom que voltou'],
      [ai, OFFER],
      [patient, 'Sim'],
    ] satisfies [MessageAuthor, string][];
    const result = await bookAndRegister(lines, { judged: true });
    expect(result.booked).toHaveProperty(STEP, OPEN_AFTER_BOOKING);
    expect(result).toMatchObject({ handoff: true, stored: 1 });
  });
});

describe('onlyAccepts', () => {
  it.each(['Sim', 'ok, pode marcar', 'às 19h', 'Isso, obrigado!'])('%s', (text) => {
    expect(onlyAccepts(text)).toBe(true);
  });
  it.each(['Sim, tem estacionamento', 'pode ser?', '', 'sim, quero a sala tranquila'])(
    'not "%s"',
    (text) => {
      expect(onlyAccepts(text)).toBe(false);
    },
  );
});
