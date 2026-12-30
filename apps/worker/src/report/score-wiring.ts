import { aiConfigured, aiEnvSchema, createEnvGateway } from '@app/ai';
import { CONVERSATION_SCORE_QUEUE, type Db } from '@app/db';
import type { PgBoss } from 'pg-boss';
import { scoreTenantDay } from './conversation-score.ts';
import type { ReviewLog } from './quality-review.ts';

/** H-299: every day 06:00 (Brasília), for the day before; every open account, no switch. */
export const CONVERSATION_SCORE_CRON = '0 6 * * *';
const CONVERSATION_SCORE_TZ = 'America/Sao_Paulo';
const SCORED = 'conversation_score.done';
const SCORE_FAILED = 'conversation_score.failed';
const UNKNOWN = 'unknown';

interface ScoreWiring {
  boss: PgBoss;
  db: Db;
  nodeEnv: string;
  log: ReviewLog;
}

export async function startConversationScore({ boss, db, nodeEnv, log }: ScoreWiring) {
  const env = aiEnvSchema.parse(process.env);
  if (!aiConfigured(env)) return;
  const gateway = createEnvGateway({ db, env, nodeEnv });
  await boss.schedule(CONVERSATION_SCORE_QUEUE.name, CONVERSATION_SCORE_CRON, null, {
    tz: CONVERSATION_SCORE_TZ,
  });
  await boss.work(CONVERSATION_SCORE_QUEUE.name, async () => {
    const tenants = await db.client.tenant.findMany({
      where: { dataDeletedAt: null },
      select: { id: true },
    });
    let scored = 0;
    for (const { id: tenantId } of tenants) {
      try {
        scored += await scoreTenantDay({ db, gateway }, { tenantId, now: new Date() });
      } catch (error) {
        // One account's failure never stops the others; the error name only, never its text.
        log({ tenantId, error: error instanceof Error ? error.name : UNKNOWN }, SCORE_FAILED);
      }
    }
    log({ tenants: tenants.length, scored }, SCORED);
  });
}
