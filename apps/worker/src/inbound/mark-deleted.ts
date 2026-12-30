import type { InboundEvent, InboundKind } from '@app/channels';
import { ConversationControl, lockConversation, MessageAuthor, type Tx } from '@app/db';
import { onPatientMessage, type TurnRequest } from '../conversation/schedule.ts';

type Deleted = Extract<InboundEvent, { kind: typeof InboundKind.deleted }>;

/**
 * H-271: what its author deleted on WhatsApp is no longer read by the assistant (its queries ask
 * for `deletedAt: null`). The professional still sees it, marked, until the retention job.
 * Returns the turn, if any, that replaces one that may have already read it.
 */
export async function markDeleted(
  tx: Tx,
  { channelId, event }: { channelId: string; event: Deleted },
): Promise<TurnRequest[]> {
  const [message] = await tx.message.updateManyAndReturn({
    where: { channelId, providerMessageId: event.providerMessageId, deletedAt: null },
    data: { deletedAt: event.at },
    select: { conversationId: true, author: true, createdAt: true },
  });
  if (!message) return [];
  // The lock first: a reply being delivered now settles `pendingSince` before it is read here.
  await lockConversation(tx, message.conversationId);
  const conversation = await tx.conversation.findUniqueOrThrow({
    where: { id: message.conversationId },
  });
  // The summary may quote it: it is written again from the messages that are left.
  if (conversation.summaryUntil && message.createdAt <= conversation.summaryUntil)
    await tx.conversation.update({
      where: { id: conversation.id },
      data: { summary: null, summaryUntil: null },
    });
  const { control, pendingSince } = conversation;
  const unanswered =
    message.author === MessageAuthor.patient &&
    control === ConversationControl.ai &&
    pendingSince !== null &&
    message.createdAt >= pendingSince;
  const turn = unanswered ? await onPatientMessage(tx, conversation, new Date()) : null;
  return turn ? [turn] : [];
}
