import type { InboundEvent, InboundKind } from '@app/channels';
import type { Tx } from '@app/db';

type Deleted = Extract<InboundEvent, { kind: typeof InboundKind.deleted }>;

/**
 * H-271: what its author deleted on WhatsApp is not read by the assistant nor shown in the panel.
 * The text goes now; a stored file keeps its reference so the retention job can erase it.
 */
export async function eraseDeleted(
  tx: Tx,
  { channelId, event }: { channelId: string; event: Deleted },
): Promise<void> {
  await tx.message.updateMany({
    where: { channelId, providerMessageId: event.providerMessageId },
    data: { text: null, deletedAt: event.at },
  });
}
