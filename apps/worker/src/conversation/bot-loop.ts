import {
  ActorType,
  ControlReason,
  ConversationControl,
  MessageAuthor,
  MessageDirection,
  setControl,
  type Tx,
} from '@app/db';

// H-220 (owner, 21/12/2026): another company's bot answering the assistant (a Claro menu, a
// collection bot) made a ping-pong of 21 replies in 7 minutes. Many assistant replies in a short
// window plus a patient text that repeats word for word is a bot, not a person: stop quietly.

const WINDOW_MS = 300_000;
const MAX_REPLIES = 4;
/** Short lines ("ok", "tô olhando minha agenda") repeat in real chats; a bot's menu is long. */
const MIN_REPEATED_LENGTH = 40;

export async function botLoopDetected(tx: Tx, conversationId: string): Promise<boolean> {
  const createdAt = { gte: new Date(Date.now() - WINDOW_MS) };
  const replies = await tx.message.count({
    where: { conversationId, author: MessageAuthor.ai, createdAt },
  });
  if (replies < MAX_REPLIES) return false;
  const inbound = await tx.message.findMany({
    where: { conversationId, direction: MessageDirection.inbound, createdAt },
    select: { text: true },
  });
  const texts = inbound
    .map((message) => message.text?.trim() ?? '')
    .filter((text) => text.length >= MIN_REPEATED_LENGTH);
  return new Set(texts).size < texts.length;
}

/** No reply and no notice to the bot; the professional sees it under their control, no auto-resume. */
export const stopBotLoop = (tx: Tx, input: { tenantId: string; conversationId: string }) =>
  setControl(tx, {
    ...input,
    to: ConversationControl.human,
    reason: ControlReason.system,
    actor: { type: ActorType.assistant },
  });
