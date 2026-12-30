import { HEALTH_URGENCY_TERMS } from '@app/agent';
import { anonymize } from '@app/core';
import { MessageAuthor, MessageDirection, type Tx } from '@app/db';
import { contactNamesOf, looksLikeHealth } from '../setup/tone-learn/select.ts';

// H-79: what the professional's reply (or correction) can become. The patient's question and the
// reply are anonymized in code (names, phones, documents, addresses, dates), and any text that
// talks about health is dropped whole: the patient's complaint is never stored (CLAUDE.md).

/** The patient messages right before the answer that are read as "the question". */
const QUESTION_MESSAGES = 3;
/** Rows read back to find them: the question plus a few answers in between. */
const LOOKBACK = 6;
const QUESTION_MAX = 300;
const EMPTY = '';

export const LearnKind = { reply: 'reply', rating: 'rating' } as const;
export type LearnKind = (typeof LearnKind)[keyof typeof LearnKind];

export interface LearnDraft {
  kind: LearnKind;
  question: string;
  answer: string;
  /** Something talked about health and was left out: the professional writes it in general words. */
  healthRemoved: boolean;
}

export interface Cleaned {
  text: string;
  health: boolean;
}

/** Anonymized text, or empty when it talks about health. */
export function cleanText(text: string, names: readonly string[]): Cleaned {
  if (looksLikeHealth(text, HEALTH_URGENCY_TERMS)) return { text: EMPTY, health: true };
  return { text: anonymize(text, names).trim(), health: false };
}

export interface AnswerMessage {
  id: string;
  conversationId: string;
  author: MessageAuthor;
  text: string;
  createdAt: Date;
}

/** An answer of the assistant or the professional, with text, in this conversation. */
export async function answerMessage(
  tx: Tx,
  ids: { conversationId: string; messageId: string },
): Promise<AnswerMessage | null> {
  const row = await tx.message.findFirst({
    where: {
      id: ids.messageId,
      conversationId: ids.conversationId,
      direction: MessageDirection.outbound,
      author: { in: [MessageAuthor.ai, MessageAuthor.human] },
      imported: false,
      redactedAt: null,
      deletedAt: null,
      text: { not: null },
    },
    select: { id: true, conversationId: true, author: true, text: true, createdAt: true },
  });
  return row?.text ? { ...row, text: row.text } : null;
}

/** The patient's last messages before the answer, after the previous outbound one. */
async function questionBefore(tx: Tx, message: AnswerMessage): Promise<string> {
  const rows = await tx.message.findMany({
    where: {
      conversationId: message.conversationId,
      imported: false,
      redactedAt: null,
      deletedAt: null,
      createdAt: { lt: message.createdAt },
    },
    orderBy: { createdAt: 'desc' },
    take: LOOKBACK,
    select: { author: true, text: true },
  });
  const firstOutbound = rows.findIndex((row) => row.author !== MessageAuthor.patient);
  const asked = firstOutbound < 0 ? rows : rows.slice(0, firstOutbound);
  return asked
    .slice(0, QUESTION_MESSAGES)
    .toReversed()
    .flatMap((row) => (row.text ? [row.text] : []))
    .join(' ')
    .slice(0, QUESTION_MAX);
}

/** Names to mask: every contact of the tenant and the professionals. */
export async function namesToMask(tx: Tx): Promise<string[]> {
  const professionals = await tx.professional.findMany({ select: { name: true } });
  return [...(await contactNamesOf(tx)), ...professionals.map((p) => p.name)];
}

/** The draft shown for review. Nothing is saved here. */
export async function learnDraft(tx: Tx, message: AnswerMessage): Promise<LearnDraft> {
  const names = await namesToMask(tx);
  const question = cleanText(await questionBefore(tx, message), names);
  const isReply = message.author === MessageAuthor.human;
  const answer = isReply ? cleanText(message.text, names) : { text: EMPTY, health: false };
  return {
    kind: isReply ? LearnKind.reply : LearnKind.rating,
    question: question.text,
    answer: answer.text,
    healthRemoved: question.health || answer.health,
  };
}
