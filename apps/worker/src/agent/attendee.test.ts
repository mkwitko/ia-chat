import { AgendaToolName } from '@app/agent';
import { MessageAuthor, MessageDirection, MessageStatus, MessageType } from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createToolDb,
  MONDAY_10,
  OFFER_TIME,
  PATIENT_NAME,
  runTool,
  toolTenant,
  type ToolBase,
} from './tool-fixture.ts';

// H-155: "para minha mãe Ana" books for her; the contact stays the writer. Name only; a name
// with health wording is dropped. Fictitious data, no model.

const db = createToolDb();
afterAll(() => db.client.$disconnect());

let base: ToolBase;
const ATTENDEE = 'Ana Teste';

beforeEach(async () => {
  base = await toolTenant(db);
  await runTool(
    base,
    { name: AgendaToolName.availability, input: { servico: 'sessao', a_partir_de: '2027-01-01' } },
    { now: OFFER_TIME },
  );
  await db.withTenant(base.tenantId, async (tx) => {
    const { channelId } = await tx.conversation.findUniqueOrThrow({
      where: { id: base.conversationId },
    });
    await tx.message.create({
      data: {
        tenantId: base.tenantId,
        channelId,
        conversationId: base.conversationId,
        type: MessageType.text,
        direction: MessageDirection.inbound,
        author: MessageAuthor.patient,
        text: 'às 10h, para a minha mãe',
        status: MessageStatus.received,
      },
    });
  });
});

const book = (paraQuem: string | undefined, health = false) =>
  runTool(
    { ...base, health: () => Promise.resolve(health) },
    {
      name: AgendaToolName.book,
      input: {
        servico: 'Sessão',
        inicio: MONDAY_10,
        nome_paciente: PATIENT_NAME,
        para_quem: paraQuem,
        confirmado: true,
      },
    },
  );

const stored = () =>
  db.withTenant(base.tenantId, async (tx) => ({
    appointment: await tx.appointment.findFirstOrThrow({ select: { attendeeName: true } }),
    contact: await tx.contact.findFirstOrThrow({ select: { name: true } }),
  }));

describe('agendar with para_quem (H-155)', () => {
  it('stores the attendee on the appointment and leaves the contact name alone', async () => {
    expect((await book(ATTENDEE)).erro).toBeUndefined();
    const { appointment, contact } = await stored();
    expect(appointment.attendeeName).toBe(ATTENDEE);
    expect(contact.name).toBe(PATIENT_NAME);
  });

  it.each([
    ['absent', undefined, false],
    ['the writer own name', PATIENT_NAME, false],
    ['not a name', 'dor nas costas 123', false],
    ['health wording', 'Ana com hérnia', true],
  ])('stores no attendee when it is %s', async (_, name, health) => {
    expect((await book(name, health)).erro).toBeUndefined();
    expect((await stored()).appointment.attendeeName).toBeNull();
  });
});
