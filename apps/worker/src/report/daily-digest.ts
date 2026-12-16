import { localDayRange, type Db, type FailureKind } from '@app/db';
import { unansweredConversations, validationBlocks } from './quality-sql.ts';

// H-79: what the operator's daily e-mail says about one tenant and one local day. Counts, failure
// kinds and cost only: no message text and no contact name (RN-38).

const YESTERDAY = -1;
const NO_COST = 0n;

export interface DayDigest {
  tenantId: string;
  tenantName: string;
  /** Local day reviewed, `YYYY-MM-DD`. */
  day: string;
  graded: number;
  failed: number;
  kinds: Partial<Record<FailureKind, number>>;
  unanswered: number;
  validationBlocks: number;
  costMicroUsd: bigint;
}

export function readDayDigest(
  db: Db,
  { tenantId, now }: { tenantId: string; now: Date },
): Promise<DayDigest> {
  return db.withTenant(tenantId, async (tx) => {
    const { name, timezone } = await tx.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { name: true, timezone: true },
    });
    const { day, start, end } = localDayRange(now, timezone, YESTERDAY);
    const range = { start, end };
    const reviews = await tx.qualityReview.findMany({
      where: { reviewDay: new Date(`${day}T00:00:00Z`) },
      select: { passed: true, failures: true },
    });
    const kinds: DayDigest['kinds'] = {};
    for (const kind of reviews.flatMap((review) => review.failures))
      kinds[kind] = (kinds[kind] ?? 0) + 1;
    const cost = await tx.aiUsage.aggregate({
      where: { createdAt: { gte: start, lt: end } },
      _sum: { costMicroUsd: true },
    });
    return {
      tenantId,
      tenantName: name,
      day,
      graded: reviews.length,
      failed: reviews.filter((review) => !review.passed).length,
      kinds,
      unanswered: await unansweredConversations(tx, range),
      validationBlocks: await validationBlocks(tx, range),
      costMicroUsd: cost._sum.costMicroUsd ?? NO_COST,
    };
  });
}
