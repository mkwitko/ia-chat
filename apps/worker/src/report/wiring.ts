import { Feature, type EmailSender } from '@app/core';
import { qualityJudge, readExamples } from '@app/ai';
import {
  QUALITY_REVIEW_QUEUE,
  WEEKLY_REPORT_QUEUE,
  featureEnabledIn,
  workTenantQueue,
  type Db,
} from '@app/db';
import type { PgBoss } from 'pg-boss';
import { tenantOf } from '../conversation/reminder-job.ts';
import type { Deliver } from '../notify/push.ts';
import { ownerEmail } from '../trial/owner-email.ts';
import { dailyReviewEmail, hasActivity } from './daily-text.ts';
import { readDayDigest } from './daily-digest.ts';
import { reviewTenants, reviewTenantDay, type ReviewLog } from './quality-review.ts';
import { recordQualityWeek } from './quality-week.ts';
import { readWeeklyReport } from './weekly-report.ts';
import { weeklyEmail, weeklyNotice } from './weekly-text.ts';

/** Monday 08:00, in each tenant's own zone (the schedule carries `tz`). */
export const WEEKLY_CRON = '0 8 * * 1';
const REASON = 'weekly_report';

/** One schedule per tenant, keyed by the tenant; upserts, so a changed timezone is picked up. */
export function scheduleWeeklyReport(
  boss: PgBoss,
  tenant: { id: string; timezone: string },
): Promise<void> {
  return boss.schedule(
    WEEKLY_REPORT_QUEUE.name,
    WEEKLY_CRON,
    { tenantId: tenant.id, data: {} },
    { tz: tenant.timezone, key: tenant.id },
  );
}

export interface WeeklyWiring {
  boss: PgBoss;
  db: Db;
  email: EmailSender;
  deliver: Deliver;
  panelUrl: string;
}

/** E-mail to the owner and push to the subscribed browsers, after the read commits. */
export async function startWeeklyReport({ boss, db, email, deliver, panelUrl }: WeeklyWiring) {
  await workTenantQueue({
    boss,
    db,
    queue: WEEKLY_REPORT_QUEUE.name,
    handler: async (tx, _data, job) => {
      const tenantId = tenantOf(job);
      const now = new Date();
      // H-59: the quality summary is stored whatever the owner chose for the e-mail.
      if (await featureEnabledIn(tx, tenantId, Feature.qualityReport))
        await recordQualityWeek(tx, { tenantId, now });
      const report = await readWeeklyReport(tx, { tenantId, now });
      if (!report) return undefined;
      return async () => {
        const to = await ownerEmail(db, tenantId);
        if (to) await email.send(weeklyEmail({ to, report, panelUrl }));
        await deliver(tenantId, weeklyNotice(report), { reason: REASON });
      };
    },
  });
}

/** H-79: every day 10:00 (Brasília), for the day before; one sweep for every tenant turned on. */
export const QUALITY_REVIEW_CRON = '0 10 * * *';
const QUALITY_REVIEW_TZ = 'America/Sao_Paulo';
const REVIEWED = 'quality_review.done';

export interface QualityReviewWiring {
  boss: PgBoss;
  db: Db;
  /** Defaults to `process.env`. */
  source?: NodeJS.ProcessEnv;
  log: ReviewLog;
  email: EmailSender;
  panelUrl: string;
}

/** OPERATOR_EMAILS (the same variable the API reads): comma-separated, empty means nobody. */
export function operatorEmailsOf(source: NodeJS.ProcessEnv): string[] {
  return (source.OPERATOR_EMAILS ?? '')
    .split(',')
    .map((address) => address.trim())
    .filter(Boolean);
}

/** One e-mail per operator address with the day of every tenant swept; none on a quiet day. */
async function mailOperators(
  { db, source = process.env, email, panelUrl }: QualityReviewWiring,
  tenants: readonly string[],
): Promise<void> {
  const recipients = operatorEmailsOf(source);
  if (recipients.length === 0 || tenants.length === 0) return;
  const now = new Date();
  const digests = await Promise.all(
    tenants.map((tenantId) => readDayDigest(db, { tenantId, now })),
  );
  if (!hasActivity(digests)) return;
  for (const to of recipients) await email.send(dailyReviewEmail({ to, digests, panelUrl }));
}

/** Without Workers AI credentials the sweep logs and grades nothing (no other provider is used). */
export async function startQualityReview(wiring: QualityReviewWiring) {
  const { boss, db, source = process.env, log } = wiring;
  await boss.schedule(QUALITY_REVIEW_QUEUE.name, QUALITY_REVIEW_CRON, null, {
    tz: QUALITY_REVIEW_TZ,
  });
  await boss.work(QUALITY_REVIEW_QUEUE.name, async () => {
    const chat = qualityJudge(source);
    const tenants = await reviewTenants(db);
    const examples = readExamples();
    let graded = 0;
    for (const tenantId of tenants) {
      if (!chat) break;
      graded += await reviewTenantDay({ db, chat, log, examples }, { tenantId, now: new Date() });
    }
    log({ tenants: tenants.length, graded, judge: chat !== null }, REVIEWED);
    await mailOperators(wiring, tenants);
  });
}
