import { Feature } from '@app/core';
import { dailySummaryData, featureEnabledIn, type AfterCommit, type Tx } from '@app/db';
import { buildDailyNotice } from '../notify/daily-notice.ts';
import type { Notice } from '../notify/reasons.ts';

/**
 * H-108: the professional's morning summary of one tenant, at the time it chose (default 07:30).
 * Push only, counts and times, nothing when the day has nothing to say. The WhatsApp version to
 * the professional's own number is not sent: outside the 24 h window it needs a UTILITY template
 * that does not exist yet (spec 05, H-108).
 */
export async function sendDailySummary(
  tx: Tx,
  { tenantId, now }: { tenantId: string; now: Date },
  notify: (notice: Notice) => Promise<void>,
): Promise<AfterCommit | undefined> {
  if (!(await featureEnabledIn(tx, tenantId, Feature.dailySummary))) return undefined;
  const { timezone } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { timezone: true },
  });
  const notice = buildDailyNotice(await dailySummaryData(tx, { tenantId, now }), timezone);
  if (!notice) return undefined;
  return () => notify(notice);
}
