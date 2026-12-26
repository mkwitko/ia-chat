import { InboundKind, parseStoredEvents } from '@app/channels';
import { MessageAuthor, type AfterCommit, type ChatRescheduleArmer, type Tx } from '@app/db';
import { AlertEvent, type Alert } from '@app/observability';
import * as z from 'zod';
import type { TurnRequest } from '../conversation/schedule.ts';
import type { UsageNotice } from '../usage/counters.ts';
import type { TapNotice } from './reminder-tap.ts';
import { applyInboundEvents } from './apply.ts';

const jobData = z.object({ inboundEventId: z.uuid() });

export interface InboundJobDeps {
  /** RF-25: a delivery failure the operator must act on (log, Sentry and the operator panel). */
  alert: Alert;
  /** Queues the turn (E-11). Runs after commit, so the turn sees the new turn_version. */
  scheduleTurn: (tenantId: string, request: TurnRequest) => Promise<void>;
  /** Pushes the 80% and 100% franchise warnings (E-18). */
  /** Queues the media download (E-10). Runs after commit; the job reads the stored message. */
  scheduleMedia?: (tenantId: string, messageId: string) => Promise<void>;
  notifyUsage?: (tenantId: string, notice: UsageNotice | TapNotice) => void;
  /** RF-29: a connected channel went down (operator alert and the owner's push). */
  channelDown?: (tenantId: string) => void;
  /** H-227: the professional wrote from the phone: check later whether a new time was agreed. */
  armReschedule?: ChatRescheduleArmer | undefined;
}

/** inbound.process: turns one stored webhook batch into messages and statuses (RF-21). */
export async function processInboundEvent(
  tx: Tx,
  data: Record<string, unknown>,
  deps?: InboundJobDeps,
): Promise<AfterCommit | undefined> {
  const { inboundEventId } = jobData.parse(data);
  const stored = await tx.inboundEvent.findUniqueOrThrow({ where: { id: inboundEventId } });
  if (stored.processedAt || !stored.channelId) return undefined;
  const events = parseStoredEvents(stored.provider, stored.payload);
  const { alerts, turns, usage, media, channelDown } = await applyInboundEvents(tx, {
    tenantId: stored.tenantId,
    channelId: stored.channelId,
    events,
  });
  const echoes = await ownerEchoes(tx, { channelId: stored.channelId, events });
  for (const { code } of alerts) {
    deps?.alert(AlertEvent.deliveryFailure, { tenantId: stored.tenantId, code });
  }
  await tx.inboundEvent.update({
    where: { id: stored.id },
    data: { processedAt: new Date(), error: null },
  });
  return async () => {
    if (channelDown) deps?.channelDown?.(stored.tenantId);
    for (const notice of usage) deps?.notifyUsage?.(stored.tenantId, notice);
    for (const messageId of media) await deps?.scheduleMedia?.(stored.tenantId, messageId);
    for (const turn of turns) await deps?.scheduleTurn(stored.tenantId, turn);
    for (const echo of echoes) await deps?.armReschedule?.({ tenantId: stored.tenantId, ...echo });
  };
}

/** The professional's stored phone messages of this batch (conversation and stored time). */
async function ownerEchoes(
  tx: Tx,
  { channelId, events }: { channelId: string; events: ReturnType<typeof parseStoredEvents> },
) {
  const ids = events.flatMap((event) =>
    event.kind === InboundKind.ownerEcho ? [event.providerMessageId] : [],
  );
  if (ids.length === 0) return [];
  const rows = await tx.message.findMany({
    where: { channelId, providerMessageId: { in: ids }, author: MessageAuthor.human },
    select: { conversationId: true, createdAt: true },
  });
  return rows.map((row) => ({ conversationId: row.conversationId, at: row.createdAt }));
}
