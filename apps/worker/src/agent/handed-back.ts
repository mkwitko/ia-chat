import { ControlReason, ConversationControl, MessageAuthor, type Tx } from '@app/db';

// H-228 (pilot, 22/12/2026): a conversation the professional handed back still shows the
// assistant's own "o profissional vai responder", and the model repeated it three times. On the
// first reply after the return, the prompt says that promise no longer holds.

const RETURNED = new Set<string>([ControlReason.dashboard, ControlReason.pauseExpired]);

export async function handedBack(
  tx: Tx,
  conversation: {
    id: string;
    control: ConversationControl;
    controlReason: string | null;
    controlChangedAt: Date;
  },
): Promise<boolean> {
  if (conversation.control !== ConversationControl.ai) return false;
  if (!conversation.controlReason || !RETURNED.has(conversation.controlReason)) return false;
  const replied = await tx.message.count({
    where: {
      conversationId: conversation.id,
      author: MessageAuthor.ai,
      createdAt: { gt: conversation.controlChangedAt },
    },
  });
  return replied === 0;
}
