import type { InboundEvent, InboundKind } from '@app/channels';
import {
  confirmIn,
  MessageDirection,
  ScheduledMessageKind,
  ScheduledMessageState,
  type Tx,
} from '@app/db';

// H-258: a 👍 on the reminder is how many people confirm. The code reads it, whoever has the
// conversation; nothing is sent. Any other emoji, or a reaction to another message, says nothing.

const YES: ReadonlySet<string> = new Set(['👍', '❤', '🙏', '👌', '✅', '🙌', '👏']);
/** Skin tone and the "show as emoji" mark. */
const VARIANTS = /\p{Emoji_Modifier}|\uFE0F/gu;
/** A reminder leaves within this time of its planned hour (retries included, H-241). */
const SENT_WITHIN_MS = 7_200_000;

type Reaction = Extract<InboundEvent, { kind: typeof InboundKind.reaction }>;

export async function reminderReaction(
  tx: Tx,
  { tenantId, channelId, event }: { tenantId: string; channelId: string; event: Reaction },
): Promise<void> {
  if (!YES.has(event.emoji.replace(VARIANTS, ''))) return;
  const message = await tx.message.findFirst({
    where: {
      channelId,
      providerMessageId: event.providerMessageId,
      direction: MessageDirection.outbound,
    },
    select: { createdAt: true, conversation: { select: { contactId: true } } },
  });
  if (!message) return;
  const { contactId } = message.conversation;
  const now = new Date();
  const reminders = await tx.scheduledMessage.findMany({
    where: {
      contactId,
      kind: { in: [ScheduledMessageKind.reminder, ScheduledMessageKind.risk_reminder] },
      state: ScheduledMessageState.sent,
      sendAt: {
        lte: message.createdAt,
        gte: new Date(message.createdAt.getTime() - SENT_WITHIN_MS),
      },
      appointment: { startsAt: { gt: now } },
    },
    select: { appointmentId: true },
  });
  const [appointmentId, another] = [...new Set(reminders.map((one) => one.appointmentId))];
  // Two visits reminded together: the emoji does not say which one.
  if (!appointmentId || another !== undefined) return;
  await confirmIn(tx, { tenantId, contactId, appointmentId, now });
}
