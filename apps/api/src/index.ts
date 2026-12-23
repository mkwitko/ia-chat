import { aiConfigured, createEnvGateway, dbUsageStore, markedStore } from '@app/ai';
import { AsaasClient, NodeEnv, resendEmailSender, resendKeyFor } from '@app/core';
import {
  calendarAuditNow,
  chatRescheduleArmer,
  createDb,
  HANDOFF_REMINDER_DELAY_MS,
  HANDOFF_REMINDER_QUEUE,
  INBOUND_QUEUE,
  PATIENT_PAID_QUEUE,
  QUEUE_SCHEMA,
  sendTenantJob,
} from '@app/db';
import { AlertEvent, initSentry, logProcessErrors, onShutdown } from '@app/observability';
import { PgBoss } from 'pg-boss';
import { buildApp } from './app.ts';
import type { RemindHandoff } from './conversations/inbox-routes.ts';
import { parseApiEnv } from './env.ts';
import { SIMULATOR_USAGE_PREFIX } from './simulator/simulator-routes.ts';

const LISTEN_HOST = '0.0.0.0';
const QUEUE_ERROR = 'queue error';
const NO_EMAIL_PROVIDER = 'RESEND_API_KEY is required in production.';

const env = parseApiEnv(process.env);
const sentryOn = initSentry({
  service: 'api',
  dsn: env.SENTRY_DSN,
  release: env.APP_RELEASE,
  environment: env.NODE_ENV,
});
if (env.NODE_ENV === NodeEnv.production && !env.RESEND_API_KEY) throw new Error(NO_EMAIL_PROVIDER);

// App role: the queues are created by `pnpm db:migrate` (RN-02).
const boss = new PgBoss({
  connectionString: env.DATABASE_URL,
  schema: QUEUE_SCHEMA,
  migrate: false,
});
await boss.start();
const enqueueInbound = async (tenantId: string, inboundEventId: string) => {
  await sendTenantJob({
    boss,
    queue: INBOUND_QUEUE.name,
    job: { tenantId, data: { inboundEventId } },
    options: { singletonKey: inboundEventId },
  });
};

const notifyPatientPaid = async (tenantId: string) => {
  await sendTenantJob({ boss, queue: PATIENT_PAID_QUEUE.name, job: { tenantId, data: {} } });
};

const remindHandoff: RemindHandoff = async ({ tenantId, conversationId, turnId }) => {
  await sendTenantJob({
    boss,
    queue: HANDOFF_REMINDER_QUEUE.name,
    job: { tenantId, data: { conversationId, turnId } },
    options: { startAfter: new Date(Date.now() + HANDOFF_REMINDER_DELAY_MS), singletonKey: turnId },
  });
};

const db = createDb(env.DATABASE_URL);
const resendKey = resendKeyFor(env);
// Simulator (spec 10): same gateway as production, usage rows tagged `simulator:`.
const simulatorGateway = aiConfigured(env)
  ? createEnvGateway({
      db,
      env,
      nodeEnv: env.NODE_ENV,
      store: markedStore(dbUsageStore(db), SIMULATOR_USAGE_PREFIX),
    })
  : undefined;
const app = buildApp({
  env,
  db,
  enqueueInbound,
  remindHandoff,
  armReschedule: chatRescheduleArmer(boss),
  auditCalendarNow: calendarAuditNow(boss),
  notifyPatientPaid,
  ...(resendKey ? { email: resendEmailSender(resendKey) } : {}),
  ...(env.ASAAS_API_KEY
    ? { billing: new AsaasClient({ apiKey: env.ASAAS_API_KEY, baseUrl: env.ASAAS_BASE_URL }) }
    : {}),
  checkQueue: () => boss.getQueues(),
  ...(simulatorGateway ? { simulatorGateway } : {}),
});
boss.on('error', (error) => {
  app.alert(AlertEvent.queueError);
  app.log.error({ err: error }, QUEUE_ERROR);
});
if (!sentryOn) logProcessErrors(app.log);
await app.listen({ port: env.PORT, host: LISTEN_HOST });

// Graceful stop on deploy: no new connections (503 while closing), in-flight requests finish,
// then the queue and the database close.
onShutdown(app.log, async () => {
  await app.close();
  await boss.stop();
  await db.client.$disconnect();
});
