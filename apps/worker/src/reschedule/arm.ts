import { InboundKind, type InboundEvent } from '@app/channels';
import { AppointmentStatus, ConversationControl, MessageAuthor, type Tx } from '@app/db';

// H-227: which stored messages of a batch start the wait for "was a new time agreed?".
// H-258: the patient's "pode sim" too. It may come long after the professional's question, when the
// check that question armed is over and saw only a proposal.

const AGREEMENT_MS = 172_800_000;
const LIVE = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];

export interface Armed {
  conversationId: string;
  at: Date;
}

export async function messagesToArm(
  tx: Tx,
  { channelId, events }: { channelId: string; events: readonly InboundEvent[] },
): Promise<Armed[]> {
  const ids = events.flatMap((event) =>
    event.kind === InboundKind.ownerEcho || event.kind === InboundKind.message
      ? [event.providerMessageId]
      : [],
  );
  if (ids.length === 0) return [];
  const stored = { channelId, providerMessageId: { in: ids } };
  const rows = await tx.message.findMany({
    where: {
      ...stored,
      OR: [
        { author: MessageAuthor.human },
        { author: MessageAuthor.patient, conversation: talkingToHuman(new Date()) },
      ],
    },
    select: { conversationId: true, createdAt: true },
  });
  return rows.map((row) => ({ conversationId: row.conversationId, at: row.createdAt }));
}

/** The professional has the conversation, wrote in it lately, and there is a visit to move. */
const talkingToHuman = (now: Date) => ({
  control: ConversationControl.human,
  messages: {
    some: {
      author: MessageAuthor.human,
      createdAt: { gte: new Date(now.getTime() - AGREEMENT_MS) },
    },
  },
  contact: { appointments: { some: { status: { in: LIVE }, startsAt: { gt: now } } } },
});
