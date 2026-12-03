import type { FailureKind, Tx } from '@app/db';

// H-79 (spec 10, "Resultados › Qualidade das respostas"): the judge's weekly grades and the
// professional's "Resposta errada", as numbers and links. No message text.

const TREND_WEEKS = 8;
const WORST = 5;
const TOP_KINDS = 3;
const ISO_DAY_LENGTH = 10;
const MS_PER_DAY = 86_400_000;
const WEEK_DAYS = 7;

export interface ReviewSummary {
  weeks: { weekStart: string; reviewed: number; passed: number }[];
  topFailures: { kind: FailureKind; count: number }[];
  worst: { conversationId: string; name: string | null; failures: FailureKind[] }[];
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

function topKinds(lists: readonly (readonly FailureKind[])[]) {
  const counts = new Map<FailureKind, number>();
  for (const kind of lists.flat()) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return [...counts.entries()]
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, TOP_KINDS);
}

/** Null while the operator has not turned the review on for this tenant. */
export async function reviewSummary(tx: Tx, tenantId: string): Promise<ReviewSummary | null> {
  const tenant = await tx.tenant.findUnique({
    where: { id: tenantId },
    select: { qualityReviewEnabled: true },
  });
  if (!tenant?.qualityReviewEnabled) return null;
  const weeks = await trend(tx);
  const latest = weeks.at(-1);
  if (!latest) return { weeks, topFailures: [], worst: [] };
  const weekStart = new Date(`${latest.weekStart}T00:00:00Z`);
  const weekEnd = new Date(weekStart.getTime() + WEEK_DAYS * MS_PER_DAY);
  const [failed, ratings] = await Promise.all([
    tx.qualityReview.findMany({
      where: { weekStart, passed: false },
      select: {
        conversationId: true,
        failures: true,
        conversation: { select: { contact: { select: { name: true } } } },
      },
    }),
    tx.answerRating.findMany({
      where: { createdAt: { gte: weekStart, lt: weekEnd } },
      select: { reason: true },
    }),
  ]);
  const worst = failed
    .toSorted((a, b) => b.failures.length - a.failures.length)
    .slice(0, WORST)
    .map((row) => ({
      conversationId: row.conversationId,
      name: row.conversation.contact.name,
      failures: row.failures,
    }));
  const lists = [...failed.map((row) => row.failures), ratings.map((row) => row.reason)];
  return { weeks, topFailures: topKinds(lists), worst };
}
