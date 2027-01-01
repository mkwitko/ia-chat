import { noteClientUpset, notePersonalSuggestion, type Tx } from '@app/db';
import { VisitNotice } from '@app/agent';
import { NotifyReason } from '../notify/reasons.ts';
import {
  ReminderKind,
  TurnOutcome,
  type TurnDeps,
  type TurnJob,
  type TurnReply,
} from './turn-types.ts';

/** The assistant answered and goes on: nothing waits for the professional. */
const NO_REMINDER: ReadonlySet<NotifyReason> = new Set([
  NotifyReason.looksPersonal,
  NotifyReason.clientUpset,
  NotifyReason.visitMoved,
  NotifyReason.clientAbsent,
  NotifyReason.clientArrived,
  NotifyReason.clientFile,
  NotifyReason.clientPaid,
]);

const KIND_OF: Partial<Readonly<Record<NotifyReason, ReminderKind>>> = {
  [NotifyReason.draftPending]: ReminderKind.draft,
  [NotifyReason.clientWaiting]: ReminderKind.door,
};

/** After the commit, so a notice never announces an answer that was discarded. */
export async function notifyProfessional(input: {
  job: TurnJob;
  turnId: string;
  outcome: TurnOutcome;
  reply: TurnReply | null;
  deps: TurnDeps;
}): Promise<void> {
  const { job, turnId, outcome, reply, deps } = input;
  const reason = noticeReason(outcome, reply);
  if (!reason) return;
  const { tenantId, conversationId } = job;
  // A handoff is always told, even with the notice that took its place turned off (H-303).
  const ifMuted = reply?.handoff ? NotifyReason.handoff : undefined;
  deps.notify?.({ tenantId, conversationId, reason, ifMuted });
  if (NO_REMINDER.has(reason) && !reply?.handoff) return;
  // Nobody answers a handoff or approves a draft: the reminder jobs ask again later.
  await deps.scheduleReminder?.({
    tenantId,
    conversationId,
    turnId,
    kind: KIND_OF[reason] ?? ReminderKind.handoff,
  });
}

function noticeReason(outcome: TurnOutcome, reply: TurnReply | null): NotifyReason | null {
  if (outcome === TurnOutcome.draft) return NotifyReason.draftPending;
  if (!reply) return null;
  if (reply.silent) return reply.visitNotice ?? null;
  return outcome === TurnOutcome.sent ? sentReason(reply) : null;
}

function sentReason(reply: TurnReply): NotifyReason | null {
  if (reply.handoff && reply.urgent) return NotifyReason.urgency;
  if (reply.visitNotice === VisitNotice.waiting) return NotifyReason.clientWaiting;
  // H-301: marking a friend as personal is what stops the next handoffs, so that notice comes first.
  if (reply.handoff && !reply.looksPersonal) return NotifyReason.handoff;
  if (reply.visitNotice) return reply.visitNotice;
  if (reply.looksPersonal) return NotifyReason.looksPersonal;
  return reply.upset ? NotifyReason.clientUpset : null;
}

/** What the professional was told about stays marked in the conversation (H-270, H-299). */
export async function noteSigns(tx: Tx, job: TurnJob, reply: TurnReply): Promise<void> {
  if (reply.looksPersonal) await notePersonalSuggestion(tx, job);
  if (reply.upset) await noteClientUpset(tx, job);
}
