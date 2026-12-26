import type { EmailSender } from '@app/core';
import { TRIAL_SWEEP_QUEUE, type Db } from '@app/db';
import type { Alert } from '@app/observability';
import type { PgBoss } from 'pg-boss';
import type { Deliver } from '../notify/push.ts';
import { runPlanEnds } from './plan-end-notice.ts';
import { sweepTrials } from './sweep.ts';

const TRIAL_SWEPT = 'trial sweep done';
const TRIAL_SWEEP_CRON = '0 * * * *';
const RESUME_PATH = '/configuracao';

interface TrialWiring {
  boss: PgBoss;
  db: Db;
  email: EmailSender;
  deliver: Deliver;
  alert: Alert;
  webOrigin: string;
  log: (fields: object, message: string) => void;
}

/** S-05 (RF-84, RF-88): abandonment reminders and the end of the trial, once each, every hour. */
export async function startTrialSweep(wiring: TrialWiring): Promise<void> {
  const { boss, db, email, deliver, alert, webOrigin, log } = wiring;
  const urls = { resume: `${webOrigin}${RESUME_PATH}`, panel: webOrigin };
  await boss.schedule(TRIAL_SWEEP_QUEUE.name, TRIAL_SWEEP_CRON);
  await boss.work(TRIAL_SWEEP_QUEUE.name, async () => {
    log(await sweepTrials({ db, email, now: new Date(), urls, alert }), TRIAL_SWEPT);
    // H-169, H-183: courtesy plans past their end date fall back to restricted; the owner is told.
    log(await runPlanEnds({ db, email, deliver, now: new Date(), alert }), TRIAL_SWEPT);
  });
}
