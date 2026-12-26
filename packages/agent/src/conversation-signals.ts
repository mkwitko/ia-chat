import { InsistenceKind, type InsistenceCounts } from '@app/ai';
import { MINUTES_PER_DAY, MS_PER_MINUTE } from '@app/core';
import { MessageAuthor, type Tx } from '@app/db';
import { askedKinds, refusedHours } from './insistence.ts';
import { triageAnswered, triageAsked } from './triage.ts';

// H-122 (review items 11 and 20): triage and insistence were recomputed from the last 20
// messages and lost in long chats. Each turn folds the messages not read yet into booleans and
// counters on the conversation (never text) and the state reads them from there.

// ponytail: a quiet day starts the signals over (a new visit, a new complaint); a real per-visit
// session is the upgrade if this cuts a conversation in two.
const QUIET_MS = MINUTES_PER_DAY * MS_PER_MINUTE;
const SPOKEN = [MessageAuthor.patient, MessageAuthor.ai, MessageAuthor.human];

interface Signals {
  triageAsked: boolean;
  triageAnswered: boolean;
  insistDiscount: number;
  insistException: number;
  insistOutOfHours: number;
  insistHealthAdvice: number;
}
type Counter = keyof Omit<Signals, 'triageAsked' | 'triageAnswered'>;

const FIELD: Readonly<Record<InsistenceKind, Counter>> = {
  [InsistenceKind.discount]: 'insistDiscount',
  [InsistenceKind.exception]: 'insistException',
  [InsistenceKind.outOfHours]: 'insistOutOfHours',
  [InsistenceKind.healthAdvice]: 'insistHealthAdvice',
};
const EMPTY: Signals = {
  triageAsked: false,
  triageAnswered: false,
  insistDiscount: 0,
  insistException: 0,
  insistOutOfHours: 0,
  insistHealthAdvice: 0,
};

export interface ConversationSignals {
  triageDone: boolean;
  insistence: InsistenceCounts;
}

interface Said {
  author: MessageAuthor;
  text: string | null;
  createdAt: Date;
}

/** Reads the new messages into the conversation's signals and returns them for the state. */
export async function updateSignals(tx: Tx, conversationId: string): Promise<ConversationSignals> {
  const row = await tx.conversation.findUniqueOrThrow({ where: { id: conversationId } });
  const fresh = await tx.message.findMany({
    where: {
      conversationId,
      imported: false,
      deletedAt: null,
      author: { in: SPOKEN },
      ...(row.signalsUntil ? { createdAt: { gt: row.signalsUntil } } : {}),
    },
    orderBy: { createdAt: 'asc' },
    select: { author: true, text: true, createdAt: true },
  });
  const [first] = fresh;
  const last = fresh.at(-1);
  if (!first || !last) return signalsOf(row);
  const quiet =
    row.signalsUntil && first.createdAt.getTime() - row.signalsUntil.getTime() > QUIET_MS;
  const next = foldMessages(quiet ? EMPTY : pick(row), fresh);
  await tx.conversation.update({
    where: { id: conversationId },
    data: { ...next, signalsUntil: last.createdAt },
  });
  return signalsOf(next);
}

/** One count per kind per run of the person's messages (a turn), however many repeat it. */
export function foldMessages(
  start: Signals,
  messages: readonly Omit<Said, 'createdAt'>[],
): Signals {
  const next = { ...start };
  let run = new Set<InsistenceKind>();
  const flush = () => {
    for (const kind of run) next[FIELD[kind]] += 1;
    run = new Set();
  };
  for (const { author, text } of messages) {
    const said = text ?? '';
    if (author === MessageAuthor.patient) {
      for (const kind of askedKinds(said)) run.add(kind);
      next.triageAnswered ||= triageAnswered(said);
      continue;
    }
    flush();
    next.triageAsked ||= triageAsked(said);
    if (refusedHours(said)) next.insistOutOfHours += 1;
  }
  flush();
  return next;
}

const pick = (row: Signals): Signals => ({
  triageAsked: row.triageAsked,
  triageAnswered: row.triageAnswered,
  insistDiscount: row.insistDiscount,
  insistException: row.insistException,
  insistOutOfHours: row.insistOutOfHours,
  insistHealthAdvice: row.insistHealthAdvice,
});

function signalsOf(row: Signals): ConversationSignals {
  const insistence: InsistenceCounts = {};
  for (const kind of Object.values(InsistenceKind))
    if (row[FIELD[kind]] > 0) insistence[kind] = row[FIELD[kind]];
  return { triageDone: row.triageAsked || row.triageAnswered, insistence };
}
