import { ScheduledMessageState, TenantStatus, type Db } from '@app/db';
import { AlertEvent, type Alert } from '@app/observability';
import { nextAttempt } from './retry.ts';
import { deliverScheduled, DeliveryOutcome, type ReminderChannel } from './deliver.ts';

const SEND_FAILED = 'scheduled_message_send';
const NO_CONVERSATION = 'scheduled_message_no_conversation';
const BATCH_PER_TENANT = 50;

export interface SweepDeps {
  db: Db;
  channel: ReminderChannel;
  alert: Alert;
  now: Date;
  /** Tests and one-off runs: only this tenant. */
  onlyTenantId?: string;
}

export type SweepResult = Record<DeliveryOutcome | 'retried' | 'failed', number>;

const emptyResult = (): SweepResult => ({
  [DeliveryOutcome.sent]: 0,
  [DeliveryOutcome.refused]: 0,
  [DeliveryOutcome.windowClosed]: 0,
  [DeliveryOutcome.noConversation]: 0,
  [DeliveryOutcome.skipped]: 0,
  retried: 0,
  failed: 0,
});

/**
 * RF-46 and RF-47: sends what is due, tenant by tenant (RLS: one tenant per transaction).
 * Runs every minute, so "immediately" means within a minute. Safe to run concurrently: a
 * message another sweep holds is skipped.
 * ponytail: one query per active tenant per minute; a due-tenants index when there are thousands.
 */
export async function sweepScheduledMessages(deps: SweepDeps): Promise<SweepResult> {
  const result = emptyResult();
  const tenants = await deps.db.client.tenant.findMany({
    where: {
      status: { not: TenantStatus.cancelled },
      ...(deps.onlyTenantId ? { id: deps.onlyTenantId } : {}),
    },
    select: { id: true },
  });
  for (const { id } of tenants) {
    const due = await deps.db.withTenant(id, (tx) =>
      tx.scheduledMessage.findMany({
        where: { state: ScheduledMessageState.scheduled, sendAt: { lte: deps.now } },
        orderBy: { sendAt: 'asc' },
        take: BATCH_PER_TENANT,
        select: { id: true },
      }),
    );
    for (const { id: messageId } of due) await sendOne(deps, { tenantId: id, messageId, result });
  }
  return result;
}

async function sendOne(
  deps: SweepDeps,
  { tenantId, messageId, result }: { tenantId: string; messageId: string; result: SweepResult },
): Promise<void> {
  try {
    const outcome = await deps.db.withTenant(tenantId, (tx) =>
      deliverScheduled(tx, { messageId, now: deps.now, channel: deps.channel }),
    );
    result[outcome] += 1;
    // The visit stays without its reminder: someone must know.
    if (outcome === DeliveryOutcome.noConversation)
      deps.alert(AlertEvent.jobFailed, { tenantId, code: NO_CONVERSATION });
  } catch (error) {
    if (await putBack(deps, { tenantId, messageId, error })) {
      result.retried += 1;
      return;
    }
    result.failed += 1;
    deps.alert(AlertEvent.jobFailed, { tenantId, code: SEND_FAILED }, error);
  }
}

/** Another try later (H-241), or out of the queue for good. True when it will be tried again. */
async function putBack(
  { db, now }: SweepDeps,
  { tenantId, messageId, error }: { tenantId: string; messageId: string; error: unknown },
): Promise<boolean> {
  return db.withTenant(tenantId, async (tx) => {
    const { attempts: before } = await tx.scheduledMessage.findUniqueOrThrow({
      where: { id: messageId },
    });
    const attempts = before + 1;
    const sendAt = nextAttempt(error, { attempts, now });
    await tx.scheduledMessage.updateMany({
      where: { id: messageId, state: ScheduledMessageState.scheduled },
      data: sendAt ? { attempts, sendAt } : { attempts, state: ScheduledMessageState.failed },
    });
    return sendAt !== null;
  });
}
