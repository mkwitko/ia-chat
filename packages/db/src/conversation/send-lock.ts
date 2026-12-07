import {
  ConversationControl,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
} from '../../generated/prisma/enums.ts';
import { Prisma } from '../../generated/prisma/client.ts';
import type { Tx } from '../index.ts';

// Spec 03, "Trava de envio": every outbound message (worker turn, panel, draft approval)
// takes the conversation row lock first and checks control and turn_version.

export interface LockedConversation {
  control: ConversationControl;
  turnVersion: number;
}

/** `select ... for update` on the conversation row; holds until the transaction ends. */
export async function lockConversation(
  tx: Tx,
  conversationId: string,
): Promise<LockedConversation | null> {
  const [row] = await tx.$queryRaw<{ control: ConversationControl; turn_version: number }[]>(
    Prisma.sql`select control, turn_version from conversations where id = ${conversationId}::uuid for update`,
  );
  return row ? { control: row.control, turnVersion: row.turn_version } : null;
}

/** The lock passes only for the assistant's turn: control 'ai' and the version it read. */
export function turnMayDeliver(locked: LockedConversation | null, version: number): boolean {
  return locked?.control === ConversationControl.ai && locked.turnVersion === version;
}

/** The assistant turn a side effect belongs to (spec 03, "Trava de envio" for effects). */
export interface TurnRef {
  conversationId: string;
  version: number;
}

/**
 * Same check as the send lock, for a tool's write: call it inside the write's transaction, after
 * any network read and before the commit. False when a new message bumped the version or a
 * human took over.
 *
 * Linearization point: the `for update` on the conversation row. Inbound messages
 * (scheduleTurn) and takeovers (setControl) bump turn_version/control with an UPDATE of that
 * same row, so they serialize with the write: a bump committed before the lock is seen here and
 * the write is refused; a bump that comes after waits for the write to commit and counts as
 * "after the operation" (the next turn sees the effect). Never a check-then-act gap.
 */
export async function turnStillCurrent(tx: Tx, turn: TurnRef): Promise<boolean> {
  return turnMayDeliver(await lockConversation(tx, turn.conversationId), turn.version);
}

export interface OutboundRecord {
  tenantId: string;
  conversationId: string;
  author: MessageAuthor;
  text: string;
  providerMessageId: string;
  /** false: more parts of the same reply follow, so the conversation stays pending (H-111). */
  settle?: boolean;
}

/** Stores a sent message and settles the conversation (nothing pending, read, last activity). */
export async function recordOutbound(tx: Tx, record: OutboundRecord): Promise<void> {
  const { tenantId, conversationId, author, text, providerMessageId, settle = true } = record;
  const conversation = await tx.conversation.update({
    where: { id: conversationId },
    data: {
      ...(settle ? { pendingSince: null } : {}),
      unreadCount: 0,
      lastMessageAt: new Date(),
    },
  });
  await tx.message.create({
    data: {
      tenantId,
      channelId: conversation.channelId,
      conversationId,
      direction: MessageDirection.outbound,
      author,
      type: MessageType.text,
      text,
      providerMessageId,
      providerTimestamp: new Date(),
      status: MessageStatus.sent,
    },
  });
}
