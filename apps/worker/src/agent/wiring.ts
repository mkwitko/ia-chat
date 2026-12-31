import { aiConfigured, aiEnvSchema, createEnvGateway, startTracing } from '@app/ai';
import { pushEnvSchema, vapidFrom } from '../notify/push.ts';
import { createChannelSender, createChannelTyping, wahaConfig, wahaEnvSchema } from '@app/channels';
import {
  billingEnvSchema,
  NodeEnv,
  channelTokenReader,
  PatientPaymentsClient,
  googleCalendarConfig,
  googleCalendarEnvSchema,
} from '@app/core';
import {
  createCalendarResolver,
  DRAFT_REMINDER_QUEUE,
  HANDOFF_REMINDER_QUEUE,
  TURN_QUEUE,
  UNANSWERED_QUEUE,
  sendTenantJob,
  type Db,
} from '@app/db';
import { AlertEvent, withLogContext, type Alert } from '@app/observability';
import type { PgBoss } from 'pg-boss';
import * as z from 'zod';
import { remindersOf } from '../conversation/reminder-job.ts';
import { ReminderKind, runTurn, type TurnDeps } from '../conversation/turn.ts';
import { turnScheduler } from '../conversation/turn-scheduler.ts';
import { sweepEndedPauses } from '../conversation/resume.ts';
import { sweepUnanswered } from '../conversation/unanswered.ts';
import type { Notifier } from '../notify/index.ts';
import { createConversationAgent } from './respond.ts';
import { HEALTH_JUDGE_DOWN, type EventLog } from './health-guard.ts';

const TURNS_AT_ONCE = 4;
const EVERY_MINUTE = '* * * * *';
const PAUSES_ENDED = 'conversations back with the assistant';
const UNANSWERED_SWEPT = 'unanswered conversations swept';
const NOTIFY_FAILED = 'push notification failed';
const NO_AI_KEY = 'VERCEL_API_KEY missing: conversation turns are not consumed';
// RN-03: the job carries its tenant; runTurn enters withTenant for every read and write.
const turnJob = z.object({
  tenantId: z.uuid(),
  data: z.object({ conversationId: z.uuid(), version: z.number().int() }),
});
const workerEnvSchema = aiEnvSchema
  .extend({
    META_ACCESS_TOKEN: z.string().min(1).optional(),
    META_TOKEN_KEY: z.string().min(1).optional(),
    WEB_ORIGIN: z.url().optional(),
  })
  .extend(pushEnvSchema.shape)
  .extend(googleCalendarEnvSchema.shape)
  .extend(wahaEnvSchema.shape)
  .extend(billingEnvSchema.shape);

interface TurnWiring {
  boss: PgBoss;
  notifier: Notifier;
  alert: Alert;
  db: Db;
  nodeEnv: string;
  source: Record<string, string | undefined>;
  log: {
    warn: (fields: object, message: string) => void;
    info: (fields: object, message: string) => void;
  };
}

/** E-13: the conversation.turn consumer with the real agent and channel. */
export async function startTurnWorker({
  boss,
  notifier,
  alert,
  db,
  nodeEnv,
  source,
  log,
}: TurnWiring): Promise<{ shutdown: () => Promise<void> }> {
  const env = workerEnvSchema.parse(source);
  const tracing = startTracing(env, nodeEnv);
  const shutdown = async () => tracing?.shutdown();
  if (!aiConfigured(env)) {
    log.warn({}, NO_AI_KEY);
    return { shutdown };
  }
  const deps = turnDeps({ db, env, nodeEnv, log, boss, notifier, alert });
  // runTurn opens its own transactions (the model call stays outside any of them).
  // Several at once: one slow answer must not hold every other patient (H-245).
  await boss.work(TURN_QUEUE.name, { localConcurrency: TURNS_AT_ONCE }, async (jobs) => {
    for (const job of jobs) {
      const { tenantId, data } = turnJob.parse(job.data);
      const context = { jobId: job.id, queue: TURN_QUEUE.name, tenantId };
      await withLogContext({ ...context, conversationId: data.conversationId }, () =>
        runTurn(db, { tenantId, ...data }, deps),
      );
    }
  });
  await startUnansweredSweep({ boss, db, alert, turn: deps, log: log.info });
  return { shutdown };
}

async function startUnansweredSweep({ boss, log, ...deps }: UnansweredWiring): Promise<void> {
  await boss.schedule(UNANSWERED_QUEUE.name, EVERY_MINUTE);
  await boss.work(UNANSWERED_QUEUE.name, async () => {
    const schedule = turnScheduler(boss);
    const result = await sweepUnanswered({ ...deps, schedule });
    if (result.retried + result.handedOff > 0) log(result, UNANSWERED_SWEPT);
    // H-304: after the retries, so a conversation just given back is not asked for twice.
    const resumed = await sweepEndedPauses({ ...deps, schedule });
    if (resumed > 0) log({ resumed }, PAUSES_ENDED);
  });
}

interface UnansweredWiring extends Pick<TurnWiring, 'boss' | 'db' | 'alert'> {
  turn: TurnDeps;
  log: TurnWiring['log']['info'];
}

interface DepsSources {
  db: Db;
  boss: PgBoss;
  notifier: Notifier;
  alert: Alert;
  env: z.infer<typeof workerEnvSchema>;
  nodeEnv: string;
  log: TurnWiring['log'];
}

function turnDeps({ db, boss, notifier, alert, env, nodeEnv, log }: DepsSources): TurnDeps {
  const gateway = createEnvGateway({ db, env, nodeEnv });
  const senderConfig = {
    accessToken: env.META_ACCESS_TOKEN,
    readChannelToken: channelTokenReader(env.META_TOKEN_KEY),
    waha: wahaConfig(env),
    devFallback: nodeEnv !== NodeEnv.production,
    log: log.info,
  };
  return {
    respond: createConversationAgent({
      db,
      gateway,
      pushEnabled: vapidFrom(env) !== null,
      log: alertOnJudgeDown(log.warn, alert),
      // H-83: the booking link needs the panel's address; without it the tool stays off.
      ...(env.WEB_ORIGIN && {
        bookingLink: { webOrigin: env.WEB_ORIGIN.replace(/\/$/, ''), key: env.META_TOKEN_KEY },
      }),
      ...paymentsDeps(env),
      ...calendarDeps({ db, env, alert }),
    }),
    alert,
    notify: (input) => {
      // Fire and forget: a failing push must never fail the turn.
      notifier(input).catch((error: unknown) => {
        log.warn(
          { tenantId: input.tenantId, reason: input.reason, error: String(error) },
          NOTIFY_FAILED,
        );
      });
    },
    scheduleReminder: reminderScheduler(boss),
    send: createChannelSender(senderConfig),
    typing: createChannelTyping(db, senderConfig),
  };
}

/** H-210 (E): the payment link tool needs Asaas and the key of the sub-accounts, else it stays off. */
function paymentsDeps(env: z.infer<typeof workerEnvSchema>) {
  const { ASAAS_API_KEY: apiKey, PAYMENTS_TOKEN_KEY: tokenKey, ASAAS_BASE_URL: baseUrl } = env;
  if (!apiKey || !tokenKey) return {};
  return { payments: { client: new PatientPaymentsClient({ apiKey, baseUrl }), tokenKey } };
}

/** E-21: the tenant's Google Calendar, only when the credentials and the token key are set. */
function calendarDeps({ db, env, alert }: Pick<DepsSources, 'db' | 'env' | 'alert'>) {
  const config = googleCalendarConfig(env);
  return config ? { calendar: createCalendarResolver({ db, config, alert }) } : {};
}

/** RF-36 and RF-13: a delayed job per turn; the consumer checks it still applies. */
function reminderScheduler(boss: PgBoss): NonNullable<TurnDeps['scheduleReminder']> {
  return async ({ tenantId, conversationId, turnId, kind }) => {
    const draft = kind === ReminderKind.draft;
    for (const { delayMs, door } of remindersOf(kind))
      await sendTenantJob({
        boss,
        queue: draft ? DRAFT_REMINDER_QUEUE.name : HANDOFF_REMINDER_QUEUE.name,
        job: { tenantId, data: { conversationId, turnId, door } },
        options: {
          startAfter: new Date(Date.now() + delayMs),
          singletonKey: `${turnId}:${String(delayMs)}`,
        },
      });
  };
}

const JUDGE_DOWN_CODE = 'health_judge_down';

/** A judge that does not answer means nothing gets stored (M-03): the operator must know. */
function alertOnJudgeDown(log: EventLog, alert: Alert): EventLog {
  return (fields, message) => {
    log(fields, message);
    if (message !== HEALTH_JUDGE_DOWN) return;
    const { tenantId } = fields as { tenantId?: string };
    alert(AlertEvent.jobFailed, { ...(tenantId ? { tenantId } : {}), code: JUDGE_DOWN_CODE });
  };
}
