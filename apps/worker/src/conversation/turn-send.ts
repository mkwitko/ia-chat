import {
  lockConversation,
  MessageAuthor,
  MessageDirection,
  recordOutbound,
  turnMayDeliver,
  type Db,
  type Tx,
} from '@app/db';
import type { TurnDeps, TurnJob, TurnReply } from './turn-types.ts';

// H-111: a reply of several parts (text, then the Pix code) must not repeat a part when the job
// retries. Every part but the last goes out in its own committed transaction (lock, send,
// record, pendingSince kept), so a failure later cannot roll back a message the patient already
// has; the retry counts what was sent since the batch became pending and skips those parts.
// The last part stays in the caller's transaction with the handoff and the turn state.

interface Parts {
  job: TurnJob;
  reply: TurnReply;
  deps: TurnDeps;
}

const partsOf = (reply: TurnReply): string[] =>
  reply.followUp ? [reply.text, reply.followUp] : [reply.text];

async function sentSincePending(tx: Tx, conversationId: string): Promise<number> {
  const conversation = await tx.conversation.findUniqueOrThrow({ where: { id: conversationId } });
  if (!conversation.pendingSince) return 0;
  return tx.message.count({
    where: {
      conversationId,
      direction: MessageDirection.outbound,
      author: MessageAuthor.ai,
      createdAt: { gte: conversation.pendingSince },
    },
  });
}

async function sendOne(tx: Tx, { job, deps }: Parts, input: { text: string; settle: boolean }) {
  const { providerMessageId } = await deps.send(tx, {
    conversationId: job.conversationId,
    text: input.text,
  });
  await recordOutbound(tx, {
    tenantId: job.tenantId,
    conversationId: job.conversationId,
    author: MessageAuthor.ai,
    text: input.text,
    providerMessageId,
    settle: input.settle,
  });
}

/** All parts but the last, each committed on its own; parts already sent are skipped. */
export async function sendLeadingParts(db: Db, parts: Parts): Promise<void> {
  const { job } = parts;
  const leading = partsOf(parts.reply).slice(0, -1);
  if (leading.length === 0) return;
  const already = await db.withTenant(job.tenantId, (tx) =>
    sentSincePending(tx, job.conversationId),
  );
  for (const [index, text] of leading.entries()) {
    if (index < already) continue;
    const sent = await db.withTenant(job.tenantId, async (tx) => {
      const locked = await lockConversation(tx, job.conversationId);
      if (!turnMayDeliver(locked, job.version)) return false;
      await sendOne(tx, parts, { text, settle: false });
      return true;
    });
    if (!sent) return;
  }
}

/** The last part, inside the caller's transaction (the lock is already held there). */
export async function sendFinalPart(tx: Tx, parts: Parts): Promise<void> {
  const text = partsOf(parts.reply).at(-1) ?? parts.reply.text;
  await sendOne(tx, parts, { text, settle: true });
}
