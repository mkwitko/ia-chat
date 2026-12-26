import { NotifyReason } from '../notify/reasons.ts';
import {
  ReminderKind,
  TurnOutcome,
  type TurnDeps,
  type TurnJob,
  type TurnReply,
} from './turn-types.ts';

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
  deps.notify?.({ tenantId, conversationId, reason });
  if (reason === NotifyReason.looksPersonal) return;
  // Nobody answers a handoff or approves a draft: the reminder jobs ask again later.
  const kind = reason === NotifyReason.draftPending ? ReminderKind.draft : ReminderKind.handoff;
  await deps.scheduleReminder?.({ tenantId, conversationId, turnId, kind });
}

function noticeReason(outcome: TurnOutcome, reply: TurnReply | null): NotifyReason | null {
  if (outcome === TurnOutcome.draft) return NotifyReason.draftPending;
  if (outcome !== TurnOutcome.sent || !reply) return null;
  if (!reply.handoff) return reply.looksPersonal ? NotifyReason.looksPersonal : null;
  return reply.urgent ? NotifyReason.urgency : NotifyReason.handoff;
}
