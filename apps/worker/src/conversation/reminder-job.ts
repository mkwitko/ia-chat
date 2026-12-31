import { findPendingDraft, type AfterCommit, type Tx } from '@app/db';
import type { Job } from 'pg-boss';
import * as z from 'zod';
import {
  HANDOFF_FIRST_REMINDER_MS,
  HANDOFF_REMINDER_DELAY_MS,
  needsHandoffReminder,
} from './handoff.ts';
import { NotifyReason } from '../notify/reasons.ts';
import { ReminderKind } from './turn-types.ts';

const jobData = z.object({ conversationId: z.uuid(), door: z.boolean().default(false) });
const draftJobData = jobData.extend({ turnId: z.uuid() });

/** RF-13 hypothesis H-15: a draft left alone for 30 minutes reminds the professional once. */
const DRAFT_REMINDER_DELAY_MS = 1_800_000;
/** H-303 (owner, 30/12/2026): somebody at the door cannot wait for the 15 minutes. */
const DOOR_REMINDER_MS = 180_000;
const HANDOFF_REMINDERS_MS = [HANDOFF_FIRST_REMINDER_MS, HANDOFF_REMINDER_DELAY_MS];
const DELAYS_MS: Readonly<Record<ReminderKind, readonly number[]>> = {
  [ReminderKind.draft]: [DRAFT_REMINDER_DELAY_MS],
  [ReminderKind.handoff]: HANDOFF_REMINDERS_MS,
  [ReminderKind.door]: [DOOR_REMINDER_MS, ...HANDOFF_REMINDERS_MS],
};

/** When to remind; `door` marks the early one, which has its own notice. */
export const remindersOf = (kind: ReminderKind): { delayMs: number; door: boolean }[] =>
  DELAYS_MS[kind].map((delayMs) => ({ delayMs, door: delayMs === DOOR_REMINDER_MS }));

/** RF-36: the handoff is still unanswered; tell the professional again. */
export async function remindHandoff(
  tx: Tx,
  data: Record<string, unknown>,
  notify: (conversationId: string, reason: NotifyReason) => void,
): Promise<AfterCommit | undefined> {
  const { conversationId, door } = jobData.parse(data);
  if (await needsHandoffReminder(tx, conversationId))
    notify(conversationId, door ? NotifyReason.clientStillWaiting : NotifyReason.handoffReminder);
  return undefined;
}

/** RF-13: the draft is still the one waiting (not approved, edited, discarded or stale). */
export async function remindDraft(
  tx: Tx,
  data: Record<string, unknown>,
  notify: (conversationId: string) => void,
): Promise<AfterCommit | undefined> {
  const { conversationId, turnId } = draftJobData.parse(data);
  const draft = await findPendingDraft(tx, conversationId);
  if (draft?.turnId === turnId) notify(conversationId);
  return undefined;
}

const envelope = z.object({ tenantId: z.uuid() });

/** The tenant a queue job belongs to (RN-03: every job carries it). */
export function tenantOf(job: Job<unknown>): string {
  return envelope.parse(job.data).tenantId;
}
