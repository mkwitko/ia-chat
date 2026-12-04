import { executeProposal, proposalSchema } from '@app/agent';
import { AgendaError, findPendingDraft, type Calendars, type Db, type Tx } from '@app/db';
import { decideDraft, DraftAction, OutboundResult, type DraftDecision } from './outbound.ts';

// H-84: approving (or editing and sending) a draft that proposes an action runs the action
// first, through the assistant's guarded writes (turn_version of the draft, control 'ai',
// idempotency key per version). Only a committed action lets the draft go out; a slot taken or
// a turn that moved on sends nothing and tells the professional why. Discarding drops both.

export const INVALID_PROPOSAL = 'invalid_proposal';

export type DraftOutcome = OutboundResult | { failed: string };

export interface DraftRun {
  db: Db;
  tenantId: string;
  calendar: () => Promise<Calendars | undefined>;
  decision: DraftDecision;
  /** The lab's clock; production uses the real time. */
  now?: (() => Date) | undefined;
}

export async function decideWithAction(run: DraftRun): Promise<DraftOutcome> {
  const { db, tenantId, decision } = run;
  const plain = (followUps?: readonly string[]) =>
    db.withTenant(tenantId, (tx) => decideDraft(tx, { ...decision, followUps }));
  if (decision.action === DraftAction.discard) return plain();
  const pending = await db.withTenant(tenantId, (tx) => pendingOf(tx, decision.who.conversationId));
  if (pending?.draft.turnId !== decision.turnId || pending.draft.proposal === null) return plain();
  const proposal = proposalSchema.safeParse(pending.draft.proposal);
  if (!proposal.success) return { failed: INVALID_PROPOSAL };
  const done = await executeProposal(
    {
      db,
      tenantId,
      contactId: pending.contactId,
      conversationId: decision.who.conversationId,
      version: pending.draft.version,
      now: run.now?.() ?? new Date(),
      calendar: await run.calendar(),
    },
    proposal.data,
  );
  if (done.ok) return plain(done.messages);
  return done.error === AgendaError.turnChanged ? OutboundResult.stale : { failed: done.error };
}

async function pendingOf(tx: Tx, conversationId: string) {
  const draft = await findPendingDraft(tx, conversationId);
  if (!draft) return null;
  const conversation = await tx.conversation.findUniqueOrThrow({ where: { id: conversationId } });
  return { draft, contactId: conversation.contactId };
}
