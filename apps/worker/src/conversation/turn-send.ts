import { MessageAuthor, recordOutbound, type Tx } from '@app/db';
import type { TurnDeps, TurnJob, TurnReply } from './turn-types.ts';

// The reply goes out inside the caller's transaction (the lock is already held there), with the
// handoff and the turn state.

interface Parts {
  job: TurnJob;
  reply: TurnReply;
  deps: TurnDeps;
}

export async function sendFinalPart(tx: Tx, { job, reply, deps }: Parts): Promise<void> {
  const { providerMessageId } = await deps.send(tx, {
    conversationId: job.conversationId,
    text: reply.text,
  });
  await recordOutbound(tx, {
    tenantId: job.tenantId,
    conversationId: job.conversationId,
    author: MessageAuthor.ai,
    text: reply.text,
    providerMessageId,
    settle: reply.keepsPending !== true,
  });
}
