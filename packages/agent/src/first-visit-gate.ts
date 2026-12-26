import { MessageAuthor, type Tx } from '@app/db';
import { failure } from './agenda-support.ts';
import { FIRST_VISIT_ERROR, firstVisitRefusal } from './first-visit.ts';

// H-118: what firstVisitRefusal reads, from the conversation and the contact's appointments.

const SPOKEN = [MessageAuthor.patient, MessageAuthor.ai, MessageAuthor.human];

export async function visitGate(
  tx: Tx,
  { conversationId, serviceId }: { conversationId: string; serviceId: string },
) {
  const conversation = await tx.conversation.findFirst({
    where: { id: conversationId },
    select: { contactId: true },
  });
  if (!conversation) return null;
  // One transaction: sequential queries.
  const services = await tx.service.findMany({ where: { active: true, visibleToPatient: true } });
  const spoken = await spokenTexts(tx, conversationId);
  const appointment = await tx.appointment.findFirst({
    where: { contactId: conversation.contactId },
    select: { id: true },
  });
  const refusal = firstVisitRefusal(services, serviceId, {
    ...spoken,
    booked: appointment !== null,
  });
  return refusal ? { ...failure(FIRST_VISIT_ERROR), instrucao: refusal } : null;
}

/** What the person and the replies (assistant or professional) said in the conversation. */
export async function spokenTexts(tx: Tx, conversationId: string) {
  const messages = await tx.message.findMany({
    where: { conversationId, imported: false, deletedAt: null, author: { in: SPOKEN } },
    select: { author: true, text: true },
  });
  const said = (patient: boolean) =>
    messages
      .filter((message) => (message.author === MessageAuthor.patient) === patient)
      .map((message) => message.text ?? '');
  return { patient: said(true), assistant: said(false) };
}
