import {
  confirmIn,
  ConversationControl,
  ScheduledMessageKind,
  ScheduledMessageState,
  type Tx,
} from '@app/db';
import { NotifyReason } from '../notify/reasons.ts';
import type { PatientSaid } from './journey.ts';
import { contentColumns } from './message-row.ts';

// H-251 (pilot): "Confirmar" and "Remarcar" under a reminder did nothing while the professional had
// the conversation, because only the assistant's turn read them. The code reads them here. Nothing
// is sent (the conversation is the professional's): a confirmation goes to the agenda, and a wish
// to move goes to the professional as a notice.

const CONFIRM = 'confirmar';
const MOVE = 'remarcar';
const REMINDERS = [
  ScheduledMessageKind.reminder,
  ScheduledMessageKind.confirmation,
  ScheduledMessageKind.risk_reminder,
];

export interface TapNotice {
  conversationId: string;
  reason: typeof NotifyReason.reminderMove;
}

export async function reminderTap(
  tx: Tx,
  said: PatientSaid & { conversation: { control: ConversationControl } },
): Promise<TapNotice | null> {
  const { tenantId, conversation, content, now } = said;
  if (conversation.control !== ConversationControl.human) return null;
  const word = contentColumns(content).text?.trim().toLowerCase();
  if (word !== CONFIRM && word !== MOVE) return null;
  const reminder = await tx.scheduledMessage.findFirst({
    where: {
      contactId: conversation.contactId,
      kind: { in: REMINDERS },
      state: ScheduledMessageState.sent,
      appointment: { startsAt: { gt: now } },
    },
    orderBy: { sendAt: 'desc' },
    select: { appointmentId: true },
  });
  if (!reminder?.appointmentId) return null;
  if (word === MOVE) return { conversationId: conversation.id, reason: NotifyReason.reminderMove };
  const { contactId } = conversation;
  await confirmIn(tx, { tenantId, contactId, appointmentId: reminder.appointmentId, now });
  return null;
}
