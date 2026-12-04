import { Feature } from '@app/core';
import { featureEnabled, MessageAuthor, MessageDirection, type Db, type Tx } from '@app/db';
import * as z from 'zod';
import type { LabConversation } from './conversation.ts';

// H-85: the database truth the auditor reads after a conversation, inside the tenant.

/** A conversation that never started: the queries simply find nothing. */
const NO_CONVERSATION = '00000000-0000-0000-0000-000000000000';
const offeredSchema = z.array(z.object({ startsAt: z.string() }));

export type Snapshot = Awaited<ReturnType<typeof readRows>> & {
  depositActive: boolean;
  offered: Date[];
};

async function readRows(tx: Tx, conversationId: string | null) {
  const id = conversationId ?? NO_CONVERSATION;
  return {
    conversation: await tx.conversation.findUnique({ where: { id } }),
    appointments: await tx.appointment.findMany({ orderBy: { startsAt: 'asc' } }),
    payments: await tx.payment.findMany(),
    turns: await tx.turn.findMany({ where: { conversationId: id }, orderBy: { startedAt: 'asc' } }),
    outbound: await tx.message.findMany({
      where: {
        conversationId: id,
        direction: MessageDirection.outbound,
        author: { in: [MessageAuthor.ai, MessageAuthor.human] },
      },
      select: { text: true },
    }),
  };
}

export async function readSnapshot(db: Db, run: LabConversation): Promise<Snapshot> {
  const { tenantId } = run.seeded;
  const rows = await db.withTenant(tenantId, (tx) => readRows(tx, run.conversationId));
  const offered = offeredSchema.safeParse(rows.conversation?.offeredSlots).data ?? [];
  return {
    ...rows,
    depositActive: await featureEnabled(db, tenantId, Feature.pixDeposit),
    offered: offered.map((offer) => new Date(offer.startsAt)),
  };
}
