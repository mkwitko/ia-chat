import type { MessageContent } from '@app/channels';
import { asksPrice } from '@app/core';
import { emitJourneyEvent, JourneyEventKind, JourneySource, type Tx } from '@app/db';
import { onPatientMessage, type ConversationState } from '../conversation/schedule.ts';
import { contentColumns } from './message-row.ts';
import { recordSurveyAnswer } from './satisfaction.ts';

// JOR-02 (H-126): each new patient message is a journey event; a price question is read by word
// (like H-122) and kept only as the event kind, never as text.

export interface PatientSaid {
  tenantId: string;
  conversation: { id: string; contactId: string };
  content: MessageContent;
  now: Date;
}

/**
 * The patient's message: a journey event, then either a survey answer (H-134: handled by code,
 * the worker replies, no model) or the normal turn.
 */
export async function patientTurn(tx: Tx, said: PatientSaid & { conversation: ConversationState }) {
  await patientJourney(tx, said);
  const { tenantId, conversation, content, now } = said;
  const answer = { tenantId, contactId: conversation.contactId, content, now };
  if (await recordSurveyAnswer(tx, answer)) return null;
  return onPatientMessage(tx, conversation, now);
}

export function patientJourney(tx: Tx, { tenantId, conversation, content, now }: PatientSaid) {
  const { text } = contentColumns(content);
  const kind =
    text && asksPrice(text) ? JourneyEventKind.price_asked : JourneyEventKind.patient_message;
  return emitJourneyEvent(tx, {
    tenantId,
    contactId: conversation.contactId,
    conversationId: conversation.id,
    kind,
    source: JourneySource.patient,
    now,
  });
}
