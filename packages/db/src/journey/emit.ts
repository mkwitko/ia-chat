import { nextStage } from '@app/core';
import {
  AppointmentCreator,
  JourneySource,
  type JourneyEventKind,
  type JourneyStage,
} from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';

// JOR-02 (H-126): every journey event is a row (ids and enums, never text) and the conversation's
// stage snapshot, in the caller's transaction: both commit or neither does.

export interface JourneyEmit {
  tenantId: string;
  contactId: string;
  /** Absent: the contact's most recent conversation (none when booked from the panel first). */
  conversationId?: string | undefined;
  kind: JourneyEventKind;
  source: JourneySource;
  serviceId?: string | null | undefined;
  /** The appointment the event is about. */
  refId?: string | null | undefined;
  now: Date;
}

// ponytail: the snapshot follows the contact's latest conversation; a contact on two channels
// keeps the other one's stage until it gets its own event.
function conversationOf(tx: Tx, { contactId, conversationId }: JourneyEmit) {
  const select = { id: true, journeyStage: true };
  if (conversationId) return tx.conversation.findUnique({ where: { id: conversationId }, select });
  return tx.conversation.findFirst({
    where: { contactId },
    orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    select,
  });
}

/** Records the event and moves the stage (pure `nextStage`); returns the stage after it. */
export async function emitJourneyEvent(tx: Tx, event: JourneyEmit): Promise<JourneyStage | null> {
  const conversation = await conversationOf(tx, event);
  await tx.journeyEvent.create({
    data: {
      tenantId: event.tenantId,
      contactId: event.contactId,
      conversationId: conversation?.id ?? null,
      kind: event.kind,
      source: event.source,
      serviceId: event.serviceId ?? null,
      refId: event.refId ?? null,
      createdAt: event.now,
    },
  });
  if (!conversation) return null;
  const stage = nextStage(conversation.journeyStage, event.kind);
  if (stage !== conversation.journeyStage)
    await tx.conversation.update({
      where: { id: conversation.id },
      data: { journeyStage: stage, journeyStageAt: event.now },
    });
  return stage;
}

const SOURCE_OF: Readonly<Record<AppointmentCreator, JourneySource>> = {
  [AppointmentCreator.ai]: JourneySource.assistant,
  [AppointmentCreator.human]: JourneySource.professional,
  [AppointmentCreator.link]: JourneySource.patient,
};

interface AgendaWrite {
  tenantId: string;
  contactId: string;
  now: Date;
  createdBy?: AppointmentCreator | undefined;
  /** Set on the assistant's writes (the turn guard). */
  turn?: unknown;
}

/** Who caused an agenda write: the assistant's turn, the creator, or a job of the system. */
function sourceOf({ createdBy, turn }: AgendaWrite): JourneySource {
  if (turn) return JourneySource.assistant;
  return createdBy ? SOURCE_OF[createdBy] : JourneySource.system;
}

/** The journey event of an agenda write on one appointment. */
export const agendaEvent = (
  write: AgendaWrite,
  kind: JourneyEventKind,
  appointment: { id: string; serviceId: string },
): JourneyEmit => ({
  tenantId: write.tenantId,
  contactId: write.contactId,
  kind,
  source: sourceOf(write),
  serviceId: appointment.serviceId,
  refId: appointment.id,
  now: write.now,
});
