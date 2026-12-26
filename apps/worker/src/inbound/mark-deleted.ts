import type { InboundEvent, InboundKind } from '@app/channels';
import type { Tx } from '@app/db';

type Deleted = Extract<InboundEvent, { kind: typeof InboundKind.deleted }>;

/**
 * H-271: what its author deleted on WhatsApp is no longer read by the assistant (its queries ask
 * for `deletedAt: null`). The professional still sees it, marked, until the retention job.
 */
export async function markDeleted(
  tx: Tx,
  { channelId, event }: { channelId: string; event: Deleted },
): Promise<void> {
  await tx.message.updateMany({
    where: { channelId, providerMessageId: event.providerMessageId },
    data: { deletedAt: event.at },
  });
}
