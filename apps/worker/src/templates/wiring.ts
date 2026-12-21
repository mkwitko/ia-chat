import { decryptToken } from '@app/core';
import { TEMPLATE_DEFAULTS_QUEUE, TEMPLATE_STATUS_QUEUE, type Db } from '@app/db';
import type { Alert } from '@app/observability';
import type { PgBoss } from 'pg-boss';
import { metaGraph, sweepTemplates, TemplateJob } from './sweep.ts';

const EVERY_15_MINUTES = '*/15 * * * *';
const DAILY = '30 6 * * *';
const DONE = 'template sweep done';

export interface TemplateWiring {
  boss: PgBoss;
  db: Db;
  alert: Alert;
  /** META_TOKEN_KEY reads each channel's own token; META_ACCESS_TOKEN is the dev fallback. */
  source: NodeJS.ProcessEnv;
  log: (fields: object, message: string) => void;
}

/** H-214: template status every 15 minutes, the default sync daily and once at start. */
export async function startTemplateSync(wiring: TemplateWiring): Promise<void> {
  const { boss, db, alert, log } = wiring;
  const { META_TOKEN_KEY: tokenKey, META_ACCESS_TOKEN: accessToken } = wiring.source;
  const graphFor = (stored: string | null) => {
    const token = stored && tokenKey ? decryptToken(stored, tokenKey) : accessToken;
    return token ? metaGraph(token) : null;
  };
  const run = async (job: TemplateJob) => {
    const count = await sweepTemplates({ db, alert, graphFor, job, now: new Date() });
    if (count > 0) log({ job, count }, DONE);
  };
  await boss.schedule(TEMPLATE_STATUS_QUEUE.name, EVERY_15_MINUTES);
  await boss.work(TEMPLATE_STATUS_QUEUE.name, () => run(TemplateJob.status));
  await boss.schedule(TEMPLATE_DEFAULTS_QUEUE.name, DAILY);
  await boss.work(TEMPLATE_DEFAULTS_QUEUE.name, () => run(TemplateJob.defaults));
  await run(TemplateJob.defaults);
}
