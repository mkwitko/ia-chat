import { MessageAuthor, MessageDirection, type Db, type Tx } from '@app/db';
import * as z from 'zod';
import type { LabConversation } from './conversation.ts';

// H-85: the database truth the auditor reads after a conversation, inside the tenant.

/** A conversation that never started: the queries simply find nothing. */
const NO_CONVERSATION = '00000000-0000-0000-0000-000000000000';
const offeredSchema = z.array(z.object({ startsAt: z.string() }));

/** H-263: messages of a scenario's past; no turn of the run sent them. */
export const BEFORE = 'before.';

export type Snapshot = Awaited<ReturnType<typeof readRows>> & {
  offered: Date[];
};

async function readRows(tx: Tx, conversationId: string | null) {
  const id = conversationId ?? NO_CONVERSATION;
  return {
    conversation: await tx.conversation.findUnique({ where: { id } }),
    appointments: await tx.appointment.findMany({ orderBy: { startsAt: 'asc' } }),
    turns: await tx.turn.findMany({ where: { conversationId: id }, orderBy: { startedAt: 'asc' } }),
    outbound: await tx.message.findMany({
      where: {
        conversationId: id,
        direction: MessageDirection.outbound,
        author: { in: [MessageAuthor.ai, MessageAuthor.human] },
        OR: [{ providerMessageId: null }, { NOT: { providerMessageId: { startsWith: BEFORE } } }],
      },
      select: { text: true },
    }),
  };
}

/** The run, or a recorded one read back (rejudge.ts): its tenant and conversation are enough. */
export type SnapshotRun = Pick<LabConversation, 'conversationId'> & {
  seeded: { tenantId: string };
};

export async function readSnapshot(db: Db, run: SnapshotRun): Promise<Snapshot> {
  const { tenantId } = run.seeded;
  const rows = await db.withTenant(tenantId, (tx) => readRows(tx, run.conversationId));
  const offered = offeredSchema.safeParse(rows.conversation?.offeredSlots).data ?? [];
  return {
    ...rows,
    offered: offered.map((offer) => new Date(offer.startsAt)),
  };
}
