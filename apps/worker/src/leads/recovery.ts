import {
  JourneyStage,
  MS_PER_DAY,
  RECOVERY_REPEAT_DAYS,
  Setback,
  recoveryReasonOf,
  type RecoveryReason,
  type RecoveryTexts,
} from '@app/core';
import {
  AppointmentStatus,
  JourneyEventKind,
  MessageDirection,
  ScheduledMessageKind,
  ScheduledMessageState,
  contactPackages,
  type Tx,
} from '@app/db';

// JOR-05 (H-130): which message a quiet contact gets, if any. The reason comes from the journey
// stage (JOR-02) and the agenda; its text is the one the owner approved. Otherwise a lead that
// never booked keeps the single generic message of H-44.

/** What goes out: a reasoned recovery, or the generic lead follow-up (reason null). */
export interface RecoveryPlan {
  kind: typeof ScheduledMessageKind.recovery | typeof ScheduledMessageKind.lead_follow_up;
  reason: RecoveryReason | null;
  text: string;
}

export interface Approved {
  texts: RecoveryTexts;
  /** H-44's generic text; null until approved. */
  leadText: string | null;
}

interface Target {
  contactId: string;
  stage: JourneyStage | null;
  now: Date;
}

const LIVE = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];
const SETBACKS = [JourneyEventKind.cancelled, JourneyEventKind.no_show];
const AFTER_VISIT: ReadonlySet<JourneyStage> = new Set([
  JourneyStage.attended,
  JourneyStage.followUp,
]);
/** Messages that ask the client to come back: one of them unanswered is an open recovery. */
const ASKING_KINDS = [
  ScheduledMessageKind.recovery,
  ScheduledMessageKind.lead_follow_up,
  ScheduledMessageKind.follow_up,
];

export async function recoveryPlan(
  tx: Tx,
  target: Target,
  approved: Approved,
): Promise<RecoveryPlan | null> {
  const reason = await reasonFor(tx, target);
  const text = reason ? approved.texts[reason] : undefined;
  if (reason && text) return { kind: ScheduledMessageKind.recovery, reason, text };
  // No reason, or no text approved for it: a lead that never booked gets H-44's message.
  if (!approved.leadText) return null;
  const booked = await tx.appointment.count({ where: { contactId: target.contactId } });
  return booked > 0
    ? null
    : { kind: ScheduledMessageKind.lead_follow_up, reason: null, text: approved.leadText };
}

async function reasonFor(tx: Tx, { contactId, stage, now }: Target) {
  const bookedAhead = await tx.appointment.count({
    where: { contactId, status: { in: LIVE }, startsAt: { gt: now } },
  });
  return recoveryReasonOf({
    stage,
    setback: stage === JourneyStage.serviceClarified ? await lastSetback(tx, contactId) : null,
    packageFinished: stage !== null && AFTER_VISIT.has(stage) && (await packageDone(tx, contactId)),
    bookedAhead: bookedAhead > 0,
  });
}

async function lastSetback(tx: Tx, contactId: string): Promise<Setback | null> {
  const event = await tx.journeyEvent.findFirst({
    where: { contactId, kind: { in: SETBACKS } },
    orderBy: { createdAt: 'desc' },
    select: { kind: true },
  });
  if (!event) return null;
  return event.kind === JourneyEventKind.no_show ? Setback.noShow : Setback.cancelled;
}

async function packageDone(tx: Tx, contactId: string): Promise<boolean> {
  const latest = (await contactPackages(tx, contactId)).at(-1);
  return latest !== undefined && latest.remaining <= 0;
}

/**
 * H-130: one message per reason and contact every 90 days (the generic one: once, H-44), and
 * never while an earlier one is still unanswered.
 */
export async function recoveryAllowed(
  tx: Tx,
  { contactId, plan, now }: { contactId: string; plan: RecoveryPlan; now: Date },
): Promise<boolean> {
  const since = new Date(now.getTime() - RECOVERY_REPEAT_DAYS * MS_PER_DAY);
  const repeated = await tx.scheduledMessage.count({
    where: plan.reason
      ? { contactId, kind: plan.kind, recoveryReason: plan.reason, sendAt: { gte: since } }
      : { contactId, kind: plan.kind },
  });
  if (repeated > 0) return false;
  return !(await openRecovery(tx, contactId));
}

async function openRecovery(tx: Tx, contactId: string): Promise<boolean> {
  const last = await tx.scheduledMessage.findFirst({
    where: { contactId, kind: { in: ASKING_KINDS }, state: ScheduledMessageState.sent },
    orderBy: { sendAt: 'desc' },
    select: { sendAt: true },
  });
  if (!last) return false;
  const answered = await tx.message.count({
    where: {
      conversation: { contactId },
      direction: MessageDirection.inbound,
      createdAt: { gt: last.sendAt },
    },
  });
  return answered === 0;
}
