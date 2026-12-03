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
import { reviewTenants, reviewTenantWeek, type ReviewLog } from './quality-review.ts';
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

/** H-79: Monday 10:00 (Brasília), after the weekly reports; one sweep for every tenant turned on. */
export const QUALITY_REVIEW_CRON = '0 10 * * 1';
const QUALITY_REVIEW_TZ = 'America/Sao_Paulo';
const REVIEWED = 'quality_review.done';

export interface QualityReviewWiring {
  boss: PgBoss;
  db: Db;
  source: NodeJS.ProcessEnv;
  log: ReviewLog;
}

/** Without Workers AI credentials the sweep logs and grades nothing (no other provider is used). */
export async function startQualityReview({ boss, db, source, log }: QualityReviewWiring) {
  await boss.schedule(QUALITY_REVIEW_QUEUE.name, QUALITY_REVIEW_CRON, null, {
    tz: QUALITY_REVIEW_TZ,
  });
  await boss.work(QUALITY_REVIEW_QUEUE.name, async () => {
    const chat = qualityJudge(source);
    const tenants = chat ? await reviewTenants(db) : [];
    const examples = readExamples();
    let graded = 0;
    for (const tenantId of tenants) {
      if (!chat) break;
      graded += await reviewTenantWeek({ db, chat, log, examples }, { tenantId, now: new Date() });
    }
    log({ tenants: tenants.length, graded, judge: chat !== null }, REVIEWED);
  });
}
