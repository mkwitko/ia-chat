import type { Proposal, VisitNotice } from '@app/agent';
import type { FileSeen } from '@app/core';
import type { HandoffReason, MessageType, Tx } from '@app/db';
import type { Alert } from '@app/observability';
import type { Notifier } from '../notify/push.ts';
import type { Clock } from './clock.ts';
import type { Restriction } from './restricted.ts';

/** Spec 03: sent when generation passes 45 s; the professional is notified. */
export const BUSY_MESSAGE = 'Só um instante, já te respondo.';

export const TurnOutcome = {
  stale: 'stale',
  sent: 'sent',
  aborted: 'aborted',
  draft: 'draft',
  skipped: 'skipped',
  discarded: 'discarded',
} as const;
export type TurnOutcome = (typeof TurnOutcome)[keyof typeof TurnOutcome];

/** RF-13: send now, or keep as a draft for the professional to approve. */
export const DeliveryMode = { send: 'send', draft: 'draft' } as const;
export type DeliveryMode = (typeof DeliveryMode)[keyof typeof DeliveryMode];

/** What a delayed reminder job checks: an unanswered handoff (somebody at the door: sooner) or an unapproved draft. */
export const ReminderKind = { handoff: 'handoff', door: 'door', draft: 'draft' } as const;
export type ReminderKind = (typeof ReminderKind)[keyof typeof ReminderKind];

export interface TurnMessage {
  id: string;
  type: MessageType;
  /** Text, caption or audio transcript. */
  text: string | null;
  /** RF-24: the media failed for good (or never arrived in time). */
  mediaUnavailable?: boolean;
  /** H-309: the kind of image or document; absent when it was not read. */
  file?: FileSeen | undefined;
  /** Spec 03: the audio was cut at three minutes. */
  audioTruncated?: boolean;
}

export interface TurnReply {
  text: string;
  model: string;
  /** JOR-01: the fixed rules version the model read; absent on fixed answers (no model). */
  promptVersion?: string | undefined;
  costMicroUsd: bigint;
  mode: DeliveryMode;
  /** The assistant handed off (RF-35): control goes to the professional after this answer. */
  handoff: boolean;
  /** H-306: the kind of handoff, stored in the turn; absent counts as `other`. */
  handoffReason?: HandoffReason | undefined;
  /** H-309: nothing goes to the person; only the notice does. */
  silent?: boolean;
  /** H-245: "já te respondo" answers nothing: the patient's messages stay pending. */
  keepsPending?: boolean;
  /** Emergency answer: the professional is told right away (spec 10, "Notificações"). */
  urgent?: boolean;
  /** H-270: probably not a patient; the professional is asked to mark it as personal. */
  looksPersonal?: boolean;
  /** H-299: the client sounds unhappy; the professional is told, once a day at most. */
  upset?: boolean;
  /** H-301: what the professional is told while the assistant goes on answering. */
  visitNotice?: VisitNotice | undefined;
  /** H-59: the answer failed the output checks twice (counted in the quality report). */
  validationBlocked?: boolean;
  /** H-253: names of the checks it failed (blocking or advisory), never the text. */
  violations?: readonly string[];
  /** H-84: the action a draft carries; it runs only when the professional approves. */
  proposal?: Proposal | undefined;
}

export interface RespondInput {
  tenantId: string;
  conversationId: string;
  turnId: string;
  /** turn_version claimed: the tools' writes re-check it (spec 03). */
  version: number;
  messages: readonly TurnMessage[];
}

/** The assistant (E-13) and the channel (E-09) seen from the turn. */
export interface TurnDeps {
  /** null: nothing to answer (a lone sticker); the pending messages are settled. */
  respond: (input: RespondInput) => Promise<TurnReply | null>;
  send: (
    tx: Tx,
    input: { conversationId: string; text: string },
  ) => Promise<{ providerMessageId: string }>;
  /** Marks the patient's last message read and shows "typing" (spec 03, step 1). */
  typing?: (input: {
    tenantId: string;
    conversationId: string;
    providerMessageId: string;
  }) => Promise<void>;
  /** Tells the professional (Web Push, E-16). Never carries message content (RN-38). */
  notify?: (input: Parameters<Notifier>[0]) => void;
  /** Queues the delayed reminder (RF-36 for handoffs, RF-13 for drafts). */
  scheduleReminder?: (input: {
    tenantId: string;
    conversationId: string;
    turnId: string;
    kind: ReminderKind;
  }) => Promise<void>;
  /** Raised when a turn is aborted (past 45 s): ids only. */
  alert?: Alert;
  clock?: Clock;
}

export interface TurnJob {
  tenantId: string;
  conversationId: string;
  version: number;
}

/** What claiming the pending messages hands to the generation step. */
export interface Claimed {
  turnId: string;
  messages: TurnMessage[];
  lastProviderMessageId: string | null;
  /** E-18: the model must not be called; H-217: `silent` also sends nothing. */
  restriction: Restriction;
  /** H-217: the waiting message already went out in the last 24 h. */
  waitingSent: boolean;
  contactId: string;
}
