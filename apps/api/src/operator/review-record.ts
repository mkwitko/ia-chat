import type { FailureKind, Tx } from '@app/db';

// H-113: the judge's daily grades are an internal record (operator area only) until the judge
// agrees with the owner on new conversations. Ids, counts and failure kinds; no message text and
// no contact name. The professional never reads this: see apps/api/src/results/quality-routes.ts.

const TREND_DAYS = 14;
const WORST = 5;
const ISO_DAY_LENGTH = 10;

export interface ReviewRecord {
  days: { reviewDay: string; reviewed: number; passed: number }[];
  /** Conversations the judge failed in the latest graded day, most failures first. */
  failed: { conversationId: string; failures: FailureKind[] }[];
}

const isoDay = (date: Date) => date.toISOString().slice(0, ISO_DAY_LENGTH);

async function trend(tx: Tx) {
  const rows = await tx.qualityReview.groupBy({
    by: ['reviewDay', 'passed'],
    _count: true,
    orderBy: { reviewDay: 'desc' },
  });
  const days = new Map<string, { reviewDay: string; reviewed: number; passed: number }>();
  for (const row of rows) {
    const key = isoDay(row.reviewDay);
    const day = days.get(key) ?? { reviewDay: key, reviewed: 0, passed: 0 };
    day.reviewed += row._count;
    if (row.passed) day.passed += row._count;
    days.set(key, day);
  }
  return [...days.values()].slice(0, TREND_DAYS).toReversed();
}

export async function reviewRecord(tx: Tx): Promise<ReviewRecord> {
  const days = await trend(tx);
  const latest = days.at(-1);
  if (!latest) return { days, failed: [] };
  const rows = await tx.qualityReview.findMany({
    where: { reviewDay: new Date(`${latest.reviewDay}T00:00:00Z`), passed: false },
    select: { conversationId: true, failures: true },
  });
  const failed = rows.toSorted((a, b) => b.failures.length - a.failures.length).slice(0, WORST);
  return { days, failed };
}
