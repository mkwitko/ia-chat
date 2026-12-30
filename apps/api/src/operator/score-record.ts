import type { ConversationProblem, Tx } from '@app/db';

// H-299: the daily scores, operator area only (H-113). Ids, numbers and kinds of problem.

const DAYS = 14;
const WORST = 10;
const TOP_SCORE = 10;
const ISO_DAY_LENGTH = 10;

export interface ScoreRecord {
  days: { day: string; conversations: number; average: number }[];
  /** The lowest scores of those days; a conversation with no problem never shows. */
  worst: { conversationId: string; day: string; score: number; problems: ConversationProblem[] }[];
}

const isoDay = (date: Date) => date.toISOString().slice(0, ISO_DAY_LENGTH);

export async function scoreRecord(tx: Tx): Promise<ScoreRecord> {
  const rows = await tx.conversationScore.groupBy({
    by: ['day'],
    _count: true,
    _avg: { score: true },
    orderBy: { day: 'desc' },
    take: DAYS,
  });
  const oldest = rows.at(-1);
  if (!oldest) return { days: [], worst: [] };
  const worst = await tx.conversationScore.findMany({
    where: { day: { gte: oldest.day }, score: { lt: TOP_SCORE } },
    orderBy: [{ score: 'asc' }, { day: 'desc' }],
    take: WORST,
    select: { conversationId: true, day: true, score: true, problems: true },
  });
  return {
    days: rows
      .map(({ day, _count, _avg }) => ({
        day: isoDay(day),
        conversations: _count,
        average: _avg.score ?? 0,
      }))
      .toReversed(),
    worst: worst.map((row) => ({ ...row, day: isoDay(row.day) })),
  };
}
