import { aiConfigured, aiEnvSchema, createEnvGateway } from '@app/ai';
import { googleCalendarConfig, googleCalendarEnvSchema } from '@app/core';
import {
  CHAT_RESCHEDULE_QUEUE,
  chatRescheduleArmer,
  createCalendarResolver,
  type ChatRescheduleArmer,
  type Db,
} from '@app/db';
import { withLogContext, type Alert } from '@app/observability';
import type { PgBoss } from 'pg-boss';
import * as z from 'zod';
import { healthGuard } from '../agent/health-guard.ts';
import type { NotifyReason } from '../notify/reasons.ts';
import { gatewayDecider } from './decide.ts';
import { runChatReschedule, type RescheduleTarget } from './job.ts';

const NO_AI_KEY = 'VERCEL_API_KEY missing: chat reschedules are not read';
const DONE = 'chat reschedule checked';

const jobSchema = z.object({
  tenantId: z.uuid(),
  data: z.object({ conversationId: z.uuid(), at: z.iso.datetime() }),
});

export interface ChatRescheduleWiring {
  boss: PgBoss;
  db: Db;
  alert: Alert;
  nodeEnv: string;
  source: Record<string, string | undefined>;
  /** Tells the professional, by push, about one conversation. */
  remind: (tenantId: string, reason: NotifyReason) => (conversationId: string) => void;
  /** Ids and the outcome only (RN-38): never message text. */
  log: {
    warn: (fields: object, message: string) => void;
    info: (fields: object, message: string) => void;
  };
}

/** H-227: off (with a warning, and nothing armed) without the AI gateway; Google is optional. */
export async function startChatReschedule(
  wiring: ChatRescheduleWiring,
): Promise<ChatRescheduleArmer | undefined> {
  const { boss, db, alert, nodeEnv, source, log } = wiring;
  const env = aiEnvSchema.parse(source);
  if (!aiConfigured(env)) {
    log.warn({}, NO_AI_KEY);
    return undefined;
  }
  const google = googleCalendarConfig(googleCalendarEnvSchema.parse(source));
  const gateway = createEnvGateway({ db, env, nodeEnv });
  const deps = {
    db,
    health: (scope: RescheduleTarget) => healthGuard({ gateway, log: log.warn, scope }),
    tell: ({ tenantId, conversationId }: RescheduleTarget, reason: NotifyReason) => {
      wiring.remind(tenantId, reason)(conversationId);
    },
    decide: gatewayDecider(gateway),
    calendar: google ? createCalendarResolver({ db, config: google, alert }) : undefined,
  };
  await boss.work(CHAT_RESCHEDULE_QUEUE.name, async (jobs) => {
    for (const job of jobs) {
      const { tenantId, data } = jobSchema.parse(job.data);
      const context = { jobId: job.id, queue: CHAT_RESCHEDULE_QUEUE.name, tenantId };
      await withLogContext(context, async () => {
        const target = { tenantId, conversationId: data.conversationId, at: new Date(data.at) };
        const outcome = await runChatReschedule(deps, target);
        log.info({ conversationId: data.conversationId, outcome }, DONE);
      });
    }
  });
  return chatRescheduleArmer(boss);
}
