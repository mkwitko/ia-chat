import {
  ConversationControl,
  ScheduledMessageKind,
  ScheduledMessageState,
} from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';

// Spec 03, "Controle da conversa" (RF-30 to RF-34): who answers the patient, and why.

export const ControlReason = {
  ownerEcho: 'owner_echo',
  dashboard: 'dashboard',
  agentHandoff: 'agent_handoff',
  safety: 'safety',
  system: 'system',
  pauseExpired: 'pause_expired',
  /** H-221: the professional marked the contact as personal. */
  personal: 'personal',
} as const;
export type ControlReason = (typeof ControlReason)[keyof typeof ControlReason];

export const ActorType = {
  user: 'user',
  system: 'system',
  assistant: 'assistant',
  operator: 'operator',
} as const;
export type ActorType = (typeof ActorType)[keyof typeof ActorType];

export const CONTROL_CHANGED_ACTION = 'conversation.control_changed';
/** H-270: it looks like a friend or another company; only the professional marks it personal. */
export const LOOKS_PERSONAL_ACTION = 'conversation.looks_personal';
const LOOKS_PERSONAL_REASON = 'looks_personal';
/** H-299: the client sounds unhappy; the assistant goes on and the professional is told. */
export const CLIENT_UPSET_ACTION = 'conversation.client_upset';
const CLIENT_UPSET_REASON = 'client_upset';
const AUDIT_ENTITY = 'conversation';

export interface ControlChange {
  tenantId: string;
  conversationId: string;
  to: ConversationControl;
  reason: ControlReason;
  actor: { type: ActorType; id?: string | undefined };
}

/**
 * Changes who answers, in the caller's transaction. Bumps turn_version so any turn in
 * flight is discarded at the send lock (A-03, A-04). Returns false when nothing changed.
 */
export async function setControl(tx: Tx, change: ControlChange): Promise<boolean> {
  const current = await tx.conversation.findUniqueOrThrow({ where: { id: change.conversationId } });
  const pauseExpiresAt = await pauseUntil(tx, change);
  if (current.control === change.to) {
    // H-211: the professional wrote again; the quiet time counts from this message.
    if (PROFESSIONAL_ACTIVITY.has(change.reason) && current.controlReason !== ControlReason.safety)
      await tx.conversation.update({ where: { id: current.id }, data: { pauseExpiresAt } });
    return false;
  }
  await tx.conversation.update({
    where: { id: change.conversationId },
    data: {
      control: change.to,
      controlReason: change.reason,
      controlChangedAt: new Date(),
      pauseExpiresAt,
      // A-06: back with the assistant, nothing old is pending; only the next message counts.
      pendingSince: null,
      turnVersion: { increment: 1 },
    },
  });
  if (change.to === ConversationControl.human) await suspendFollowUps(tx, change.conversationId);
  await tx.auditLog.create({
    data: {
      tenantId: change.tenantId,
      actorType: change.actor.type,
      actorId: change.actor.id ?? null,
      action: CONTROL_CHANGED_ACTION,
      entity: AUDIT_ENTITY,
      entityId: change.conversationId,
      before: { control: current.control, reason: current.controlReason },
      after: { control: change.to, reason: change.reason },
    },
  });
  return true;
}

const looksPersonalNote = (conversationId: string) => ({
  entity: AUDIT_ENTITY,
  entityId: conversationId,
  action: LOOKS_PERSONAL_ACTION,
});

/** H-270: suggested once per conversation; the professional is not asked again. */
export const personalSuggested = async (tx: Tx, conversationId: string): Promise<boolean> =>
  (await tx.auditLog.count({ where: looksPersonalNote(conversationId) })) > 0;

export async function notePersonalSuggestion(
  tx: Tx,
  { tenantId, conversationId }: { tenantId: string; conversationId: string },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      ...looksPersonalNote(conversationId),
      tenantId,
      actorType: ActorType.assistant,
      after: { control: ConversationControl.ai, reason: LOOKS_PERSONAL_REASON },
    },
  });
}

const upsetNote = (conversationId: string) => ({
  entity: AUDIT_ENTITY,
  entityId: conversationId,
  action: CLIENT_UPSET_ACTION,
});

export const upsetNotedSince = async (
  tx: Tx,
  conversationId: string,
  since: Date,
): Promise<boolean> =>
  (await tx.auditLog.count({
    where: { ...upsetNote(conversationId), createdAt: { gte: since } },
  })) > 0;

export async function noteClientUpset(
  tx: Tx,
  { tenantId, conversationId }: { tenantId: string; conversationId: string },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      ...upsetNote(conversationId),
      tenantId,
      actorType: ActorType.assistant,
      after: { control: ConversationControl.ai, reason: CLIENT_UPSET_REASON },
    },
  });
}

const MS_PER_MINUTE = 60_000;
/** The professional writing (phone or panel): each message restarts the quiet time. */
const PROFESSIONAL_ACTIVITY = new Set<string>([ControlReason.ownerEcho, ControlReason.dashboard]);

/** Urgent handoff, H-220's bot loop (it would loop again) and H-221's personal contact. */
const NO_RESUME = new Set<string>([
  ControlReason.safety,
  ControlReason.system,
  ControlReason.personal,
]);

/**
 * H-211 (owner, 21/12/2026): under human control the assistant answers again after the tenant's
 * resume_after_minutes without a professional message (checked at the next patient message).
 * Never for an urgent handoff, nor when the tenant turned it off (null).
 */
async function pauseUntil(tx: Tx, change: ControlChange): Promise<Date | null> {
  if (change.to !== ConversationControl.human || NO_RESUME.has(change.reason)) return null;
  const { resumeAfterMinutes } = await tx.tenant.findUniqueOrThrow({
    where: { id: change.tenantId },
    select: { resumeAfterMinutes: true },
  });
  return resumeAfterMinutes === null
    ? null
    : new Date(Date.now() + resumeAfterMinutes * MS_PER_MINUTE);
}

/** RF-31: in human control, follow-ups of the conversation stop; appointment reminders go on. */
async function suspendFollowUps(tx: Tx, conversationId: string): Promise<void> {
  await tx.scheduledMessage.updateMany({
    where: {
      conversationId,
      kind: ScheduledMessageKind.follow_up,
      state: ScheduledMessageState.scheduled,
    },
    data: { state: ScheduledMessageState.cancelled },
  });
}
