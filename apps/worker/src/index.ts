import { parseEnv } from '@app/core';
import {
  AlertEvent,
  createAlert,
  createLogger,
  initSentry,
  logProcessErrors,
  onShutdown,
  startReadinessServer,
} from '@app/observability';
import {
  INBOUND_QUEUE,
  QUEUES,
  QUEUE_SCHEMA,
  RECONCILE_QUEUE,
  HANDOFF_REMINDER_QUEUE,
  DRAFT_REMINDER_QUEUE,
  createDb,
  recordOpsEvent,
  watchDeadLetters,
  workTenantQueue,
} from '@app/db';
import { PgBoss } from 'pg-boss';
import { startTurnWorker } from './agent/wiring.ts';
import { remindDraft, remindHandoff, tenantOf } from './conversation/reminder-job.ts';
import { NotifyReason, startDelivery, startNotifier } from './notify/index.ts';
import { startConversationScore } from './report/score-wiring.ts';
import { startQualityReview, startWeeklyReport } from './report/wiring.ts';
import { startNightlySummary } from './agenda/wiring.ts';
import { turnScheduler } from './conversation/turn-scheduler.ts';
import { mediaScheduler, startMediaWorker } from './media/wiring.ts';
import { channelDownNotifier, startSessionHealth } from './channel/wiring.ts';
import { processInboundEvent } from './inbound/job.ts';
import { findStaleMessages } from './inbound/reconcile.ts';
import { workerEmailSender } from './trial/log-sender.ts';
import { startTrialSweep } from './trial/wiring.ts';
import { startReminderSweep } from './reminders/wiring.ts';
import { startBilling } from './billing/wiring.ts';
import { startTenantDeletion } from './retention/wiring.ts';
import { withCalendarNotice } from './calendar/disconnected-notice.ts';
import { emailFallback } from './notify/email-fallback.ts';
import { startOperatorDigest } from './ops-digest.ts';
import { startCalendarReconcile } from './calendar/reconcile.ts';
import { startCalendarAudit } from './calendar/audit-wiring.ts';
import { startDiagnosis } from './diagnosis/wiring.ts';
import { startPaidNotice } from './payments/paid-notice.ts';
import { startTemplateSync } from './templates/wiring.ts';
import { startChatReschedule } from './reschedule/wiring.ts';

const WORKER_READY = 'worker ready';
const RECONCILE_CODE = 'no_status_after_1h';
const REMINDER_FAILED = 'reminder push failed';
// RF-26: every morning, in the clinics' time zone.
const RECONCILE_CRON = '0 7 * * *';
const RECONCILE_TZ = 'America/Sao_Paulo';
const DEFAULT_WEB_ORIGIN = 'http://localhost:5173';

const env = parseEnv(process.env);
const log = createLogger({ service: 'worker', ...env, level: env.LOG_LEVEL });
const sentryOn = initSentry({
  service: 'worker',
  dsn: env.SENTRY_DSN,
  release: env.APP_RELEASE,
  environment: env.NODE_ENV,
});
if (!sentryOn) logProcessErrors(log);
const db = createDb(env.DATABASE_URL);
const alert = createAlert({ log, record: (row) => recordOpsEvent(db, row) });
// App role: no schema migration here; `pnpm db:migrate` owns it (RN-02).
const boss = new PgBoss({
  connectionString: env.DATABASE_URL,
  schema: QUEUE_SCHEMA,
  migrate: false,
});
boss.on('error', (error) => {
  alert(AlertEvent.queueError, {}, error);
});

await boss.start();
for (const queue of QUEUES) {
  await watchDeadLetters({
    boss,
    queue: queue.name,
    onDead: ({ queue: deadQueue, jobId, tenantId }) => {
      alert(AlertEvent.deadLetter, { queue: deadQueue, jobId, ...(tenantId ? { tenantId } : {}) });
    },
  });
}

const appLog = { warn: log.warn.bind(log), info: log.info.bind(log) };
const webOrigin = process.env.WEB_ORIGIN ?? DEFAULT_WEB_ORIGIN;
const email = workerEmailSender(env, (fields, message) => {
  log.info(fields, message);
});
const fallback = emailFallback({ db, email, panelUrl: webOrigin });
const notifySetup = { db, nodeEnv: env.NODE_ENV, source: process.env, log: appLog, fallback };
const notifier = startNotifier(notifySetup);
const deliver = startDelivery(notifySetup);
const calendarAlert = withCalendarNotice(alert, deliver);
const remind = (tenantId: string, reason: NotifyReason) => (conversationId: string) => {
  notifier({ tenantId, conversationId, reason }).catch((error: unknown) => {
    log.error({ tenantId, error: String(error) }, REMINDER_FAILED);
  });
};

// H-227: the professional rescheduled in the chat: the appointment follows ("Desfazer").
const chatSetup = { ...notifySetup, boss, alert: calendarAlert, remind };
const armReschedule = await startChatReschedule(chatSetup);
await workTenantQueue({
  boss,
  db,
  queue: INBOUND_QUEUE.name,
  handler: (tx, data) =>
    processInboundEvent(tx, data, {
      alert,
      scheduleTurn: turnScheduler(boss),
      scheduleMedia: mediaScheduler(boss),
      armReschedule,
      notifyUsage: (tenantId, { reason, conversationId }) => {
        remind(tenantId, reason)(conversationId);
      },
      channelDown: channelDownNotifier(alert, deliver),
    }),
});

// RF-36 and RF-13: the reminders push the professional again (spec 10, "Notificações").
await workTenantQueue({
  boss,
  db,
  queue: HANDOFF_REMINDER_QUEUE.name,
  handler: (tx, data, job) =>
    remindHandoff(tx, data, (id, reason) => {
      remind(tenantOf(job), reason)(id);
    }),
});
await workTenantQueue({
  boss,
  db,
  queue: DRAFT_REMINDER_QUEUE.name,
  handler: (tx, data, job) =>
    remindDraft(tx, data, remind(tenantOf(job), NotifyReason.draftReminder)),
});

await boss.schedule(RECONCILE_QUEUE.name, RECONCILE_CRON, null, { tz: RECONCILE_TZ });
await boss.work(RECONCILE_QUEUE.name, async () => {
  for (const { tenantId } of await findStaleMessages(db, new Date())) {
    alert(AlertEvent.deliveryFailure, { tenantId, code: RECONCILE_CODE });
  }
});

// RF-15: the professional's agenda for tomorrow, at the time each tenant chose (default 20:00).
await startNightlySummary({ boss, setup: notifySetup });

// S-05 (RF-84, RF-88): abandonment reminders and the end of the trial, once each, every hour.
await startTrialSweep({ boss, db, email, deliver, alert, webOrigin, log: appLog.info });

// Research 09 #2: the owner's Monday report (e-mail and push), scheduled with the summaries.
await startWeeklyReport({ boss, db, email, deliver, panelUrl: webOrigin });

// H-79: the judge grades yesterday's answers of the tenants the operator turned on (capped), then
// the operators get one daily e-mail.
await startQualityReview({ boss, db, log: appLog.info, email, panelUrl: webOrigin });

// H-299: the score of yesterday's conversations, for the operator area.
await startConversationScore({ boss, db, nodeEnv: env.NODE_ENV, log: appLog.info });

// H-249: alerts and access requests reach the operators, at most one e-mail an hour.
await startOperatorDigest({ boss, db, email, panelUrl: webOrigin, source: process.env });

// E-25: reconciliation with Asaas, overdue ladder and overage, once a day.
await startBilling({ boss, db, alert, email, panelUrl: webOrigin, log: appLog.info });

// E-26 (RF-63): accounts closed for 30 days are erased, once a day.
await startTenantDeletion({ boss, db, alert, source: process.env, log: appLog.info });

// E-22 (RF-46, RF-47): confirmations and reminders, every minute.
await startReminderSweep({
  boss,
  db,
  alert,
  notify: notifier,
  nodeEnv: env.NODE_ENV,
  accessToken: process.env.META_ACCESS_TOKEN,
  tokenKey: process.env.META_TOKEN_KEY,
  log: appLog.info,
  anamnesis: { webOrigin, keySet: Boolean(process.env.HEALTH_DATA_KEY) },
});
// H-214: the clients' Meta templates: status every 15 minutes, default sync daily.
await startTemplateSync({ boss, db, alert, source: process.env, log: appLog.info });
// JOR-01 (H-124): failed Google writes tried again every 15 minutes, 3 times at most.
await startCalendarReconcile({
  boss,
  db,
  alert: calendarAlert,
  deliver,
  source: process.env,
  log: appLog.info,
});
// H-176: our future appointments against the Google events, every hour (no AI, never auto-fixes).
await startCalendarAudit({
  boss,
  db,
  alert: calendarAlert,
  deliver,
  source: process.env,
  log: appLog.info,
});
// H-175: each tenant's last 24 hours against its own previous week, every hour (no AI).
await startDiagnosis({ boss, db, alert, deliver, log: appLog.info });
// H-210: "Pagamento recebido" when a patient pays a charge.
await startPaidNotice({ boss, db, deliver });
// E-09b (RF-29): QR code sessions checked every 5 minutes.
await startSessionHealth({ boss, db, alert, deliver, source: process.env, log: appLog.info });
await startMediaWorker({ boss, db, nodeEnv: env.NODE_ENV, source: process.env, log: appLog });
const turns = await startTurnWorker({
  boss,
  db,
  notifier,
  alert: calendarAlert,
  nodeEnv: env.NODE_ENV,
  source: process.env,
  log: appLog,
});

const readiness = env.WORKER_HEALTH_PORT
  ? await startReadinessServer(env.WORKER_HEALTH_PORT, {
      database: () => db.client.$queryRaw`select 1`,
      queue: () => boss.getQueues(),
    })
  : undefined;
log.info({ healthPort: env.WORKER_HEALTH_PORT }, WORKER_READY);

onShutdown(log, async () => {
  readiness?.close();
  await turns.shutdown();
  await boss.stop();
  await db.client.$disconnect();
});
