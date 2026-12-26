import type { InboundEvent, InboundKind } from '@app/channels';
import { MessageStatus, type Tx } from '@app/db';

export type StatusEvent = Extract<InboundEvent, { kind: typeof InboundKind.status }>;

// A status only moves forward; failed replaces a message not yet delivered.
const STATUS_RANK: Readonly<Record<MessageStatus, number>> = {
  [MessageStatus.received]: 0,
  [MessageStatus.pending]: 0,
  [MessageStatus.sent]: 1,
  [MessageStatus.delivered]: 2,
  [MessageStatus.read]: 3,
  [MessageStatus.failed]: 2,
};

export async function applyStatus(tx: Tx, channelId: string, event: StatusEvent): Promise<void> {
  const status = MessageStatus[event.status];
  const lower = (Object.keys(STATUS_RANK) as MessageStatus[]).filter(
    (candidate) => STATUS_RANK[candidate] < STATUS_RANK[status],
  );
  await tx.message.updateMany({
    where: { channelId, providerMessageId: event.providerMessageId, status: { in: lower } },
    data: { status, errorCode: event.error?.code ?? null },
  });
}
