import {
  AppointmentStatus,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
} from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { AgendaToolName } from './agenda-tools.ts';
import { CONFIRM_CANCEL_FIRST } from './appointment-tools.ts';
import {
  createToolDb,
  MONDAY_9,
  OFFER_TIME,
  PATIENT_NAME,
  runTool,
  toolTenant,
  type ToolBase,
} from './tool-fixture.ts';

// Spec 04 ("cancelar exige que a mensagem anterior do paciente seja uma confirmação"); FID-02
// live run of 09/12: "quero cancelar meu ajuste de quinta" was cancelled at once, 3 of 3.

const db = createToolDb();
afterAll(() => db.client.$disconnect());

function says(base: ToolBase, author: MessageAuthor, text: string) {
  const outbound = author !== MessageAuthor.patient;
  return db.withTenant(base.tenantId, async (tx) => {
    const { channelId } = await tx.conversation.findUniqueOrThrow({
      where: { id: base.conversationId },
    });
    await tx.message.create({
      data: {
        tenantId: base.tenantId,
        conversationId: base.conversationId,
        channelId,
        author,
        text,
        type: MessageType.text,
        direction: outbound ? MessageDirection.outbound : MessageDirection.inbound,
        status: outbound ? MessageStatus.sent : MessageStatus.received,
      },
    });
  });
}

async function bookedTenant() {
  const base = await toolTenant(db);
  const availability = { servico: 'sessao', a_partir_de: '2027-01-01' };
  await runTool(
    base,
    { name: AgendaToolName.availability, input: availability },
    { now: OFFER_TIME },
  );
  const book = {
    servico: 'Sessão',
    inicio: MONDAY_9,
    nome_paciente: PATIENT_NAME,
    confirmado: true,
  };
  const booked = (await runTool(base, { name: AgendaToolName.book, input: book })) as {
    agendamento: { id: string };
  };
  return { base, cancel: { agendamento: booked.agendamento.id, confirmado: true } };
}

const status = (base: ToolBase) =>
  db.withTenant(base.tenantId, (tx) =>
    tx.appointment.findFirstOrThrow({ select: { status: true } }),
  );

describe('cancelar asks before it cancels (spec 04)', () => {
  it('refuses a cancellation no reply asked about', async () => {
    const { base, cancel } = await bookedTenant();
    await says(base, MessageAuthor.patient, 'quero cancelar minha sessão de segunda');
    const out = await runTool(base, { name: AgendaToolName.cancel, input: cancel });
    expect(out).toEqual(CONFIRM_CANCEL_FIRST);
    expect((await status(base)).status).toBe(AppointmentStatus.scheduled);
  });

  it('blocks the handoff in the same turn (H-164)', async () => {
    const { base, cancel } = await bookedTenant();
    await says(base, MessageAuthor.patient, 'quero cancelar minha sessão de segunda');
    const effects = { handoff: false };
    await runTool(base, { name: AgendaToolName.cancel, input: cancel }, { effects });
    expect(effects).toMatchObject({ cancelNeedsConfirmation: true, handoff: false });
  });

  it('cancels once the reply asked and the person said yes', async () => {
    const { base, cancel } = await bookedTenant();
    await says(base, MessageAuthor.patient, 'quero cancelar minha sessão de segunda');
    await says(base, MessageAuthor.ai, 'Confirma que quer cancelar a sessão de segunda às 9h?');
    await says(base, MessageAuthor.patient, 'sim');
    await runTool(base, { name: AgendaToolName.cancel, input: cancel });
    expect((await status(base)).status).toBe(AppointmentStatus.cancelled);
  });
});
