import { AgendaToolName } from '@app/agent';
import { MessageAuthor, MessageDirection, MessageStatus, MessageType } from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AMBIGUOUS_PICK, DAY_ONLY, UNSEEN_PICK, WAITLIST_REQUESTED } from './slot-gate.ts';
import {
  createToolDb,
  MONDAY_9,
  MONDAY_10,
  OFFER_TIME,
  PATIENT_NAME,
  runTool,
  toolTenant,
  type ToolBase,
} from './tool-fixture.ts';

// FID-03 (H-141) with the database: Monday 9h, 10h and 11h were offered; `agendar` refuses a time
// the person never said and books whenever the pick is clear. Fictitious data, no model.

const db = createToolDb();
afterAll(() => db.client.$disconnect());

let base: ToolBase;

beforeEach(async () => {
  base = await toolTenant(db);
  await runTool(
    base,
    { name: AgendaToolName.availability, input: { servico: 'sessao', a_partir_de: '2027-01-01' } },
    { now: OFFER_TIME },
  );
});

/** Messages in order: the person's, or the assistant's (`ai: true`). */
const conversation = (lines: readonly { text: string; ai?: boolean; button?: boolean }[]) =>
  db.withTenant(base.tenantId, async (tx) => {
    const { channelId } = await tx.conversation.findUniqueOrThrow({
      where: { id: base.conversationId },
    });
    const start = Date.now();
    for (const [index, { text, ai, button }] of lines.entries())
      await tx.message.create({
        data: {
          tenantId: base.tenantId,
          channelId,
          conversationId: base.conversationId,
          type: button ? MessageType.interactive_reply : MessageType.text,
          direction: ai ? MessageDirection.outbound : MessageDirection.inbound,
          author: ai ? MessageAuthor.ai : MessageAuthor.patient,
          text,
          status: MessageStatus.received,
          // One transaction gives every row the same now(): order them explicitly.
          createdAt: new Date(start + index * MS_PER_SECOND),
        },
      });
  });

const book = (inicio: string, context = base) =>
  runTool(context, {
    name: AgendaToolName.book,
    input: { servico: 'Sessão', inicio, nome_paciente: PATIENT_NAME, confirmado: true },
  });

const appointments = () => db.withTenant(base.tenantId, (tx) => tx.appointment.count());

const MS_PER_SECOND = 1000;
const OFFER_REPLY = { text: 'Na segunda tenho às 9h, 10h e 11h. Qual prefere?', ai: true };

describe('agendar refuses an ambiguous pick (H-141)', () => {
  it('"pode ser segunda" with three times that Monday: refused, nothing booked', async () => {
    await conversation([
      { text: 'quero marcar segunda' },
      OFFER_REPLY,
      { text: 'pode ser segunda' },
    ]);
    expect(await book(MONDAY_9)).toEqual(AMBIGUOUS_PICK);
    expect(await appointments()).toBe(0);
  });

  it.each([
    ['a das 9', MONDAY_9],
    ['pode ser a primeira', MONDAY_9],
    ['às 10h', MONDAY_10],
    ['10 horas', MONDAY_10],
  ])('books when the pick is clear: %s', async (text, inicio) => {
    await conversation([{ text: 'quero marcar segunda' }, OFFER_REPLY, { text }]);
    expect((await book(inicio)).erro).toBeUndefined();
    expect(await appointments()).toBe(1);
  });

  it('books when the hour came in the turn before and the reply asked to confirm it', async () => {
    await conversation([
      { text: 'tem segunda às 10h?' },
      { text: 'Tenho segunda às 10h. Confirma?', ai: true },
      { text: 'sim' },
    ]);
    expect((await book(MONDAY_10)).erro).toBeUndefined();
  });

  it('books a pick that came from a button', async () => {
    await conversation([OFFER_REPLY, { text: 'Segunda', button: true }]);
    expect((await book(MONDAY_9)).erro).toBeUndefined();
  });
});

describe('agendar needs a clear pick (H-156)', () => {
  it('refuses when the offer came in two messages and the person only said the day', async () => {
    await conversation([
      { text: 'quero marcar segunda' },
      { text: 'Na segunda tenho às 9h, 10h e 11h.', ai: true },
      { text: 'Qual prefere?', ai: true },
      { text: 'pode ser segunda' },
    ]);
    expect(await book(MONDAY_9)).toEqual(AMBIGUOUS_PICK);
  });

  it('refuses an hour the person wrote three turns ago', async () => {
    await conversation([
      { text: 'tem segunda às 10h?' },
      OFFER_REPLY,
      { text: 'hum' },
      { text: 'Qual prefere?', ai: true },
      { text: 'pode ser segunda' },
    ]);
    expect(await book(MONDAY_10)).toEqual(AMBIGUOUS_PICK);
    expect(await appointments()).toBe(0);
  });

  it('refuses when the person sent nothing readable', async () => {
    await conversation([{ text: 'quero marcar segunda' }, OFFER_REPLY, { text: '' }]);
    expect(await book(MONDAY_9)).toEqual(AMBIGUOUS_PICK);
  });

  it('books "sim" to a reply that showed that one time only', async () => {
    await conversation([
      { text: 'quero marcar segunda' },
      { text: 'Na segunda tenho às 10h. Posso agendar?', ai: true },
      { text: 'sim' },
    ]);
    expect((await book(MONDAY_10)).erro).toBeUndefined();
  });

  it('refuses "sim" to a reply that showed another time', async () => {
    await conversation([
      { text: 'quero marcar segunda' },
      { text: 'Na segunda tenho às 10h. Posso agendar?', ai: true },
      { text: 'sim' },
    ]);
    expect(await book(MONDAY_9)).toEqual(UNSEEN_PICK);
  });

  it('refuses a time that only the database offered: the sent reply was a fixed answer (H-184)', async () => {
    await conversation([
      { text: 'quero marcar uma avaliação para minha mãe Ana' },
      {
        text: 'Não passo informação de outras pessoas. Se quiser, vejo um horário para você.',
        ai: true,
      },
      { text: 'Pode ser às 10h' },
    ]);
    expect(await book(MONDAY_10)).toEqual(UNSEEN_PICK);
    expect(await appointments()).toBe(0);
  });
});

describe('agendar needs the time accepted (H-203)', () => {
  const OFFER_ONE = { text: 'Na segunda tenho às 10h. Esse horário funciona?', ai: true };

  it('refuses a reply that only restates the day', async () => {
    await conversation([{ text: 'quero marcar segunda' }, OFFER_ONE, { text: 'pod ser segunda' }]);
    expect(await book(MONDAY_10)).toEqual(DAY_ONLY);
    expect(await appointments()).toBe(0);
  });

  it('refuses a "sim" that asks for the waitlist', async () => {
    await conversation([
      { text: 'quero marcar segunda' },
      OFFER_ONE,
      { text: 'ah pode sim pode me colocar na lista só sábado de manhã mesmo' },
    ]);
    expect(await book(MONDAY_10)).toEqual(WAITLIST_REQUESTED);
    expect(await appointments()).toBe(0);
  });

  it('books a plain "pode marcar esse"', async () => {
    await conversation([{ text: 'quero marcar segunda' }, OFFER_ONE, { text: 'pode marcar esse' }]);
    expect((await book(MONDAY_10)).erro).toBeUndefined();
  });
});

describe('an answer only Jev reads (H-297)', () => {
  const judged = (accepted: boolean) => ({ ...base, slotChoice: () => Promise.resolve(accepted) });
  const EARLIEST = { text: 'o mais cedo' };

  it('books when Jev says these words chose the slot', async () => {
    await conversation([{ text: 'quero marcar segunda' }, OFFER_REPLY, EARLIEST]);
    expect((await book(MONDAY_9, judged(true))).erro).toBeUndefined();
    expect(await appointments()).toBe(1);
  });

  it('keeps the refusal when Jev says no or does not answer', async () => {
    await conversation([{ text: 'quero marcar segunda' }, OFFER_REPLY, EARLIEST]);
    expect(await book(MONDAY_9, judged(false))).toEqual(AMBIGUOUS_PICK);
    expect(await book(MONDAY_9)).toEqual(AMBIGUOUS_PICK);
  });

  it('never opens a time the person did not see', async () => {
    await conversation([
      { text: 'quero marcar segunda' },
      { text: 'Na segunda tenho às 10h. Posso agendar?', ai: true },
      { text: 'sim' },
    ]);
    expect(await book(MONDAY_9, judged(true))).toEqual(UNSEEN_PICK);
  });

  it('never books over a waitlist request', async () => {
    await conversation([OFFER_REPLY, { text: 'me coloca na lista de espera' }]);
    expect(await book(MONDAY_10, judged(true))).toEqual(WAITLIST_REQUESTED);
  });
});
