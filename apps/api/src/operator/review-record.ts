import type { FailureKind, Tx } from '@app/db';

// H-113: the judge's weekly grades are an internal record (operator area only) until the judge
// agrees with the owner on new conversations. Ids, counts and failure kinds; no message text and
// no contact name. The professional never reads this: see apps/api/src/results/quality-routes.ts.

const TREND_WEEKS = 8;
const WORST = 5;
const ISO_DAY_LENGTH = 10;

export interface ReviewRecord {
  weeks: { weekStart: string; reviewed: number; passed: number }[];
  /** Conversations the judge failed in the latest graded week, most failures first. */
  failed: { conversationId: string; failures: FailureKind[] }[];
}

const isoDay = (date: Date) => date.toISOString().slice(0, ISO_DAY_LENGTH);

async function trend(tx: Tx) {
  const rows = await tx.qualityReview.groupBy({
    by: ['weekStart', 'passed'],
    _count: true,
    orderBy: { weekStart: 'desc' },
  });
  const weeks = new Map<string, { weekStart: string; reviewed: number; passed: number }>();
  for (const row of rows) {
    const key = isoDay(row.weekStart);
    const week = weeks.get(key) ?? { weekStart: key, reviewed: 0, passed: 0 };
    week.reviewed += row._count;
    if (row.passed) week.passed += row._count;
    weeks.set(key, week);
  }
  return [...weeks.values()].slice(0, TREND_WEEKS).toReversed();
}

export async function reviewRecord(tx: Tx): Promise<ReviewRecord> {
  const weeks = await trend(tx);
  const latest = weeks.at(-1);
  if (!latest) return { weeks, failed: [] };
  const rows = await tx.qualityReview.findMany({
    where: { weekStart: new Date(`${latest.weekStart}T00:00:00Z`), passed: false },
    select: { conversationId: true, failures: true },
  });
  const failed = rows.toSorted((a, b) => b.failures.length - a.failures.length).slice(0, WORST);
  return { weeks, failed };
}
