import { AgentCopy } from '@app/agent';
import { MessageAuthor, MessageType, type Db, type Tx } from '@app/db';

/** H-217, H-219: a fixed answer goes to a conversation at most once in this window. */
const FIXED_WINDOW_MS = 86_400_000;

interface FixedText {
  conversationId: string;
  text: string;
  windowMs?: number;
}

/** True when the assistant already sent this fixed text (maybe with its introduction after). */
export async function fixedSentRecently(
  tx: Tx,
  { conversationId, text, windowMs = FIXED_WINDOW_MS }: FixedText,
): Promise<boolean> {
  const sent = await tx.message.findFirst({
    where: {
      conversationId,
      author: MessageAuthor.ai,
      text: { startsWith: text },
      createdAt: { gte: new Date(Date.now() - windowMs) },
    },
    select: { id: true },
  });
  return sent !== null;
}

/** H-219: same check as its own transaction, for the agent's pre-filter. */
export const sentToday = (
  db: Db,
  { tenantId, ...sent }: FixedText & { tenantId: string },
): Promise<boolean> => db.withTenant(tenantId, (tx) => fixedSentRecently(tx, sent));

/** H-262: the patient sent text or an audio at least once in this conversation. */
export const everWrote = (
  db: Db,
  { tenantId, conversationId }: { tenantId: string; conversationId: string },
): Promise<boolean> =>
  db.withTenant(tenantId, async (tx) => {
    const said = await tx.message.findFirst({
      where: {
        conversationId,
        author: MessageAuthor.patient,
        type: { in: [MessageType.text, MessageType.audio] },
      },
      select: { id: true },
    });
    return said !== null;
  });

/** H-219: these fixed answers go once per 24 h and never carry the introduction. */
export const PLAIN_FIXED: ReadonlySet<string> = new Set([
  AgentCopy.unsupported,
  AgentCopy.mediaUnavailable,
]);
