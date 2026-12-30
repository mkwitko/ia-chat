import type { QueueOptions, QueuePolicy } from 'pg-boss';

/** pg-boss lives in its own schema, owned by the migrator role. */
export const QUEUE_SCHEMA = 'pgboss';

const DEAD_LETTER_SUFFIX = '.dead';
const DEFAULT_RETRY_LIMIT = 3;
const DEFAULT_RETRY_DELAY_SECONDS = 5;

/** Retry with exponential backoff; after the last attempt the job goes to the dead-letter queue. */
export const DEFAULT_QUEUE_OPTIONS = {
  retryLimit: DEFAULT_RETRY_LIMIT,
  retryDelay: DEFAULT_RETRY_DELAY_SECONDS,
  retryBackoff: true,
} as const satisfies QueueOptions;

export interface QueueDefinition {
  name: string;
  /** 'short' keeps a single queued job per singletonKey (e.g. one pending turn per conversation). */
  policy?: QueuePolicy;
  options?: QueueOptions;
}

export function deadLetterName(queue: string): string {
  return `${queue}${DEAD_LETTER_SUFFIX}`;
}

/** E-09: a stored webhook batch (inbound_events) waiting to become messages and statuses. */
export const INBOUND_QUEUE: QueueDefinition = { name: 'inbound.process' };

/** E-09 (RF-26): daily list of outbound messages with no delivery status after an hour. */
export const RECONCILE_QUEUE: QueueDefinition = { name: 'messages.reconcile' };

/** E-11: one turn of a conversation, scheduled 6 to 20 s after the patient's messages. */
export const TURN_QUEUE: QueueDefinition = { name: 'conversation.turn' };

/** H-245: every minute, conversations still waiting for the assistant get a new turn. */
/** H-249: the operators' hourly e-mail with the alerts and the access requests. */
export const OPERATOR_DIGEST_QUEUE: QueueDefinition = { name: 'ops.operator-digest' };
export const UNANSWERED_QUEUE: QueueDefinition = { name: 'conversation.unanswered' };

/** E-12 (RF-36): reminds the professional of a handoff nobody answered. */
export const HANDOFF_REMINDER_QUEUE: QueueDefinition = { name: 'conversation.handoff_reminder' };
/** RF-36 default: 2 hours. ponytail: wall-clock time; business hours come with E-16 settings. */
export const HANDOFF_REMINDER_DELAY_MS = 7_200_000;
/** H-251: half of the pilot's handoffs were never answered; the first reminder comes early. */
export const HANDOFF_FIRST_REMINDER_MS = 900_000;

/** E-18b (RF-13): a draft nobody approved; the professional is reminded, nothing is sent. */
export const DRAFT_REMINDER_QUEUE: QueueDefinition = { name: 'conversation.draft_reminder' };

/** E-22b (RF-15): the nightly agenda push of one tenant; one pg-boss schedule per tenant. */
export const SUMMARY_QUEUE: QueueDefinition = { name: 'agenda.nightly_summary' };

/** H-108: the professional's morning summary of one tenant; one pg-boss schedule per tenant. */
export const DAILY_SUMMARY_QUEUE: QueueDefinition = { name: 'agenda.daily_summary' };

/** E-22b: re-reads the tenants' summary times and refreshes their schedules (every 15 minutes). */
export const SUMMARY_SYNC_QUEUE: QueueDefinition = { name: 'agenda.summary_sync' };

/** S-05: hourly sweep of trial tenants: abandonment reminders and the end of the trial. */
export const TRIAL_SWEEP_QUEUE: QueueDefinition = { name: 'trial.sweep' };

/** E-22 (RF-46, RF-47): every minute, sends the confirmations and reminders that are due. */
export const REMINDER_SWEEP_QUEUE: QueueDefinition = { name: 'reminders.sweep' };

/** E-25: daily reconciliation with Asaas, the overdue ladder and the overage charge. */
export const BILLING_RECONCILE_QUEUE: QueueDefinition = { name: 'billing.reconcile' };

/** E-10 (RF-24): downloads one inbound media to R2 and, for audio, transcribes it. */
export const MEDIA_QUEUE: QueueDefinition = { name: 'media.fetch' };
/** E-26 (RF-63): daily erasure of the data of accounts closed for 30 days. */
export const TENANT_DELETION_QUEUE: QueueDefinition = { name: 'retention.tenant_deletion' };
/** E-24b (H-49): daily purge of staged history import data the owner did not decide on. */
export const IMPORT_STAGING_PURGE_QUEUE: QueueDefinition = { name: 'retention.import_staging' };
/** H-34: daily erasure of message text and media past the retention period. */
export const MESSAGE_RETENTION_QUEUE: QueueDefinition = { name: 'retention.message_text' };

/** Research 09 #2: the owner's Monday report of one tenant; one pg-boss schedule per tenant. */
export const WEEKLY_REPORT_QUEUE: QueueDefinition = { name: 'report.weekly' };

/** H-79: Monday sweep of the tenants the operator turned on; the judge grades last week's conversations. */
export const QUALITY_REVIEW_QUEUE: QueueDefinition = { name: 'report.quality_review' };

/** H-299: every morning, the score of yesterday's conversations. */
export const CONVERSATION_SCORE_QUEUE: QueueDefinition = { name: 'report.conversation_score' };

/** E-09b (RF-29): every 5 minutes, checks each QR code session against the WAHA gateway. */
export const SESSION_HEALTH_QUEUE: QueueDefinition = { name: 'channel.session_health' };

/** JOR-01 (H-124): every 15 minutes, Google writes that failed are tried again (3 tries). */
export const CALENDAR_RECONCILE_QUEUE: QueueDefinition = { name: 'calendar.reconcile' };

/** H-175: every hour, each tenant's own numbers are checked against its own baseline (no AI). */
export const DIAGNOSIS_QUEUE: QueueDefinition = { name: 'diagnosis.sweep' };

/** H-176: every hour, our future appointments are compared with the Google events (no AI). */
export const CALENDAR_AUDIT_QUEUE: QueueDefinition = { name: 'calendar.audit' };

/** H-210: a patient paid a charge; the professional gets one push. */
export const PATIENT_PAID_QUEUE: QueueDefinition = { name: 'payments.patient_paid' };

/** H-214: every 15 minutes, asks Meta about the templates still in review (the webhook may be off). */
export const TEMPLATE_STATUS_QUEUE: QueueDefinition = { name: 'templates.status' };

/** H-214: daily (and at worker start), submits a new default to the tenants that are behind it. */
export const TEMPLATE_DEFAULTS_QUEUE: QueueDefinition = { name: 'templates.defaults' };

/** H-227: after the professional writes, a quiet wait, then "did they agree a new time?". */
export const CHAT_RESCHEDULE_QUEUE: QueueDefinition = { name: 'agenda.chat_reschedule' };

/** Every queue the app uses, created by `pnpm db:migrate` with our retry defaults. Stages add theirs here. */
export const QUEUES: readonly QueueDefinition[] = [
  INBOUND_QUEUE,
  RECONCILE_QUEUE,
  TURN_QUEUE,
  UNANSWERED_QUEUE,
  OPERATOR_DIGEST_QUEUE,
  HANDOFF_REMINDER_QUEUE,
  DRAFT_REMINDER_QUEUE,
  SUMMARY_QUEUE,
  SUMMARY_SYNC_QUEUE,
  DAILY_SUMMARY_QUEUE,
  TRIAL_SWEEP_QUEUE,
  REMINDER_SWEEP_QUEUE,
  BILLING_RECONCILE_QUEUE,
  MEDIA_QUEUE,
  TENANT_DELETION_QUEUE,
  IMPORT_STAGING_PURGE_QUEUE,
  MESSAGE_RETENTION_QUEUE,
  WEEKLY_REPORT_QUEUE,
  SESSION_HEALTH_QUEUE,
  QUALITY_REVIEW_QUEUE,
  CONVERSATION_SCORE_QUEUE,
  CALENDAR_RECONCILE_QUEUE,
  DIAGNOSIS_QUEUE,
  CALENDAR_AUDIT_QUEUE,
  TEMPLATE_STATUS_QUEUE,
  TEMPLATE_DEFAULTS_QUEUE,
  PATIENT_PAID_QUEUE,
  CHAT_RESCHEDULE_QUEUE,
];
