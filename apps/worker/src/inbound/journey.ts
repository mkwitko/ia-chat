import type { MessageContent } from '@app/channels';
import { asksPrice } from '@app/core';
import { emitJourneyEvent, JourneyEventKind, JourneySource, type Tx } from '@app/db';
import { contentColumns } from './message-row.ts';

// JOR-02 (H-126): each new patient message is a journey event; a price question is read by word
// (like H-122) and kept only as the event kind, never as text.

export interface PatientSaid {
  tenantId: string;
  conversation: { id: string; contactId: string };
  content: MessageContent;
  now: Date;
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
