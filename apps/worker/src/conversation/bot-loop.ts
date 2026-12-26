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
/** H-251: nobody reads our reply and types a long answer this fast, message after message. */
const TYPED_BY_NOBODY_MS = 10_000;
const FAST_LONG_REPLIES = 2;

export async function botLoopDetected(tx: Tx, conversationId: string): Promise<boolean> {
  const recent = await tx.message.findMany({
    where: { conversationId, createdAt: { gte: new Date(Date.now() - WINDOW_MS) } },
    orderBy: { createdAt: 'asc' },
    select: { text: true, author: true, direction: true, createdAt: true },
  });
  if (answersTooFast(recent)) return true;
  const replies = recent.filter(({ author }) => author === MessageAuthor.ai).length;
  if (replies < MAX_REPLIES) return false;
  const texts = recent.filter(({ direction }) => direction === MessageDirection.inbound);
  const long = texts.map(lengthyText).filter((text) => text !== null);
  return new Set(long).size < long.length;
}

interface Said {
  text: string | null;
  author: MessageAuthor;
  direction: MessageDirection;
  createdAt: Date;
}

const lengthyText = ({ text }: Said): string | null => {
  const said = text?.trim() ?? '';
  return said.length >= MIN_REPEATED_LENGTH ? said : null;
};

/** A bot that varies its text: only long messages, each one seconds after our reply. */
function answersTooFast(recent: readonly Said[]): boolean {
  const inbound = recent.filter(({ direction }) => direction === MessageDirection.inbound);
  if (inbound.some((one) => lengthyText(one) === null)) return false;
  const fast = recent.filter((one, index) => {
    const before = recent[index - 1];
    return (
      one.direction === MessageDirection.inbound &&
      before?.author === MessageAuthor.ai &&
      one.createdAt.getTime() - before.createdAt.getTime() < TYPED_BY_NOBODY_MS
    );
  });
  return fast.length >= FAST_LONG_REPLIES;
}

/** No reply and no notice to the bot; the professional sees it under their control, no auto-resume. */
export const stopBotLoop = (tx: Tx, input: { tenantId: string; conversationId: string }) =>
  setControl(tx, {
    ...input,
    to: ConversationControl.human,
    reason: ControlReason.system,
    actor: { type: ActorType.assistant },
  });
