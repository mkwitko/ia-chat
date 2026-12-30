import { MessageAuthor, MessageType } from '@app/db';
import type { ToolContext } from './tools.ts';

// FID-03 (H-141, H-142): what the person wrote, read by the tool guards. Text is read and
// dropped in the same call; nothing is stored or logged.

const SPOKEN = [MessageAuthor.patient, MessageAuthor.ai, MessageAuthor.human];
// ponytail: the last messages are enough for one booking exchange; a longer window if a pick
// ever sits further back than this.
const RECENT = 40;
const DIACRITICS = /\p{M}/gu;
const SPACES = /\s+/g;

export interface Said {
  patient: boolean;
  /** Written by the professional, not by the assistant. */
  professional?: boolean;
  /** Came from a button or a list (interactive reply). */
  button: boolean;
  text: string;
  createdAt: Date;
}

/** Lower case, no accents, single spaces: what the word lists match against. */
export const plain = (text: string): string =>
  text.normalize('NFD').replace(DIACRITICS, '').toLowerCase().replace(SPACES, ' ').trim();

type TextContext = Pick<ToolContext, 'db' | 'tenantId' | 'conversationId'>;

/** The conversation's latest spoken messages, oldest first. */
export async function recentSaid(context: TextContext): Promise<Said[]> {
  const { db, tenantId, conversationId } = context;
  const rows = await db.withTenant(tenantId, (tx) =>
    tx.message.findMany({
      where: { conversationId, imported: false, deletedAt: null, author: { in: SPOKEN } },
      orderBy: { createdAt: 'desc' },
      take: RECENT,
      select: { author: true, type: true, text: true, createdAt: true },
    }),
  );
  return rows.toReversed().map((row) => ({
    patient: row.author === MessageAuthor.patient,
    professional: row.author === MessageAuthor.human,
    button: row.type === MessageType.interactive_reply,
    text: row.text ?? '',
    createdAt: row.createdAt,
  }));
}

/** The person's messages since the last reply: this turn's. */
export function turnMessages(said: readonly Said[]): Said[] {
  const lastReply = said.findLastIndex((one) => !one.patient);
  return said.slice(lastReply + 1);
}

/** The text of the replies right before this turn (all of them: an offer may come in two messages). */
export function repliesBefore(said: readonly Said[], turnLength: number): string {
  const before = said.slice(0, said.length - turnLength);
  const start = before.findLastIndex((one) => one.patient) + 1;
  return before
    .slice(start)
    .map((one) => one.text)
    .join('\n');
}

/** The person's last `count` runs of messages (turns), oldest first. */
export function lastTurns(said: readonly Said[], count: number): Said[] {
  const runs: Said[][] = [];
  let inRun = false;
  for (const one of said) {
    if (one.patient && !inRun) runs.push([]);
    if (one.patient) runs.at(-1)?.push(one);
    inRun = one.patient;
  }
  return runs.slice(-count).flat();
}

export const joined = (said: readonly Said[]): string =>
  said
    .filter((one) => one.patient)
    .map((one) => one.text)
    .join('\n');
