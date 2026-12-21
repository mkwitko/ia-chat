import { MessageAuthor, type Tx } from '@app/db';

/** H-217, H-219: a fixed answer goes to a conversation at most once in this window. */
const FIXED_WINDOW_MS = 86_400_000;

/** True when the assistant already sent exactly this fixed text to the conversation in 24 h. */
export async function fixedSentRecently(
  tx: Tx,
  { conversationId, text }: { conversationId: string; text: string },
): Promise<boolean> {
  const sent = await tx.message.findFirst({
    where: {
      conversationId,
      author: MessageAuthor.ai,
      text,
      createdAt: { gte: new Date(Date.now() - FIXED_WINDOW_MS) },
    },
    select: { id: true },
  });
  return sent !== null;
}
