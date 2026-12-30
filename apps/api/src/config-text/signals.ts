import {
  ChangeKind,
  MS_PER_DAY,
  SatisfactionScore,
  tipKeySchema,
  type TipSignals,
} from '@app/core';
import { AppointmentStatus, type Tx } from '@app/db';
import * as z from 'zod';

// H-285: what is going wrong in the account, as counts. The chat's own part comes from its audit
// rows (kinds and outcomes, never the owner's sentence).
// ponytail: the audit log doubles as the store; a table of its own if the chat needs more history.

export const CHAT_ENTITY = 'config_by_text';
export const Outcome = { refused: 'refused', discarded: 'discarded' } as const;

const RECENT_DAYS = 30;
const MIN_TROUBLE = 2;
const MAX_ROWS = 300;
const LIVE = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];

const kinds = z.array(z.enum(ChangeKind)).catch([]);
const rowSchema = z.object({
  kinds: kinds.default([]),
  applied: z.number().default(0),
  outcome: z.enum(Outcome).optional(),
  dismissedTip: tipKeySchema.optional(),
});
type Row = z.infer<typeof rowSchema>;

/** Newest first: a kind that failed twice since it last went in. */
export function troubleOf(rows: readonly Row[]): ChangeKind[] {
  const solved = new Set<ChangeKind>();
  const failed = new Map<ChangeKind, number>();
  for (const { kinds: asked, applied, outcome } of rows) {
    for (const kind of asked.slice(0, applied)) solved.add(kind);
    if (!outcome) continue;
    for (const kind of new Set(asked))
      if (!solved.has(kind)) failed.set(kind, (failed.get(kind) ?? 0) + 1);
  }
  return [...failed].filter(([, times]) => times >= MIN_TROUBLE).map(([kind]) => kind);
}

async function chatHistory(tx: Tx, since: Date) {
  const rows = await tx.auditLog.findMany({
    where: { entity: CHAT_ENTITY, createdAt: { gte: since } },
    orderBy: { createdAt: 'desc' },
    take: MAX_ROWS,
    select: { after: true },
  });
  const read = rows.flatMap(({ after }) => {
    const row = rowSchema.safeParse(after);
    return row.success ? [row.data] : [];
  });
  const dismissed = new Set(read.flatMap((one) => one.dismissedTip ?? []));
  return { trouble: troubleOf(read), dismissed };
}

async function ratingReasons(tx: Tx, since: Date): Promise<string[]> {
  const found = await tx.answerRating.groupBy({
    by: ['reason'],
    where: { createdAt: { gte: since } },
    _count: { reason: true },
    orderBy: { _count: { reason: 'desc' } },
  });
  return found.map(({ reason }) => reason);
}

/** Once the owner marks anyone, they know the mark: the question is not asked again. */
async function newFaces(tx: Tx, now: Date): Promise<number> {
  if ((await tx.contact.count({ where: { returningClient: true } })) > 0) return 0;
  return tx.contact.count({
    where: {
      appointments: {
        some: { status: { in: LIVE }, startsAt: { gt: now } },
        none: { status: { not: AppointmentStatus.cancelled }, startsAt: { lte: now } },
      },
    },
  });
}

export async function tipSignals(tx: Tx, now: Date): Promise<TipSignals> {
  const since = new Date(now.getTime() - RECENT_DAYS * MS_PER_DAY);
  const recent = { gte: since };
  const [history, ratings, unhappy, noShows, faces] = await Promise.all([
    chatHistory(tx, since),
    ratingReasons(tx, since),
    tx.satisfactionResponse.count({
      where: { score: SatisfactionScore.poor, seenAt: null, createdAt: recent },
    }),
    tx.appointment.count({ where: { status: AppointmentStatus.no_show, startsAt: recent } }),
    newFaces(tx, now),
  ]);
  return { ...history, ratings, unhappy, noShows, newFaces: faces };
}
