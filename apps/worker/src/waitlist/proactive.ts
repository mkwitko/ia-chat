import { renderTemplate, type MessageTemplate } from '@app/core';
import {
  ChannelKind,
  ConversationControl,
  MessageAuthor,
  lockConversation,
  proactiveGate,
  type MessageCategory,
  recordOutbound,
  type Tx,
} from '@app/db';
import { isFinal } from '../reminders/retry.ts';
import type { ReminderChannel } from '../reminders/deliver.ts';

// M-09: the one path of the waitlist offer and the no-show message. Unlike a reminder, these are
// new conversation turns: they pass the opt-out gate (M-01), go out only while the assistant holds
// the conversation (RF-31, send lock) and only as free text inside the 24 h window. No UTILITY
// template is approved for them yet (E-00b): outside the window the professional is told instead.

export const ProactiveOutcome = {
  sent: 'sent',
  optOut: 'opt_out',
  noConversation: 'no_conversation',
  humanControl: 'human_control',
  windowClosed: 'window_closed',
  /** The provider refused for good (bad number, removed channel): never tried again. */
  failed: 'failed',
} as const;
export type ProactiveOutcome = (typeof ProactiveOutcome)[keyof typeof ProactiveOutcome];

export interface ProactiveResult {
  outcome: ProactiveOutcome;
  conversationId: string | null;
}

export interface ProactiveMessage {
  tenantId: string;
  contactId: string;
  text: string;
  now: Date;
  /** H-269: marketing also needs the client's recorded agreement. Default transactional. */
  category?: MessageCategory | undefined;
  /**
   * H-104: a service reminder (return alert) that outside the 24 h window goes as this approved
   * UTILITY template, like an appointment reminder (owner decision, 07/12/2026).
   */
  template?: { template: MessageTemplate; params: string[] } | undefined;
  /**
   * H-134: on the official channel (inside the window) this text goes with quick-reply buttons
   * instead of `text`; the QR code connection has no buttons and keeps `text`.
   */
  buttons?: { titles: readonly string[]; text: string } | undefined;
}

type Channel = Pick<ReminderChannel, 'send'> & Partial<Pick<ReminderChannel, 'sendTemplate'>>;

export async function sendProactive(
  tx: Tx,
  { message, channel }: { message: ProactiveMessage; channel: Channel },
): Promise<ProactiveResult> {
  const route = await routeOf(tx, { message, canTemplate: Boolean(channel.sendTemplate) });
  if ('refusal' in route) return route.refusal;
  const { conversationId, windowOpen, official } = route;
  const { tenantId } = message;
  const template = !windowOpen ? message.template : undefined;
  const buttons = official && !template ? message.buttons : undefined;
  const text = template
    ? renderTemplate(template.template, template.params)
    : (buttons?.text ?? message.text);
  const sending =
    template && channel.sendTemplate
      ? channel.sendTemplate(tx, {
          conversationId,
          template: template.template,
          vars: template.params,
        })
      : channel.send(tx, {
          conversationId,
          text,
          ...(buttons && { buttons: buttons.titles }),
        });
  // A refusal that will not change closes the item; anything else is tried on the next sweep.
  const accepted = await sending.catch((error: unknown) => {
    if (isFinal(error)) return null;
    throw error;
  });
  if (!accepted) return { outcome: ProactiveOutcome.failed, conversationId };
  const { providerMessageId } = accepted;
  await recordOutbound(tx, {
    tenantId,
    conversationId,
    author: MessageAuthor.system,
    text,
    providerMessageId,
  });
  return { outcome: ProactiveOutcome.sent, conversationId };
}

type Route =
  { refusal: ProactiveResult } | { conversationId: string; windowOpen: boolean; official: boolean };

/** The gate, the conversation, the send lock and the window: everything before the send. */
async function routeOf(
  tx: Tx,
  { message, canTemplate }: { message: ProactiveMessage; canTemplate: boolean },
): Promise<Route> {
  const { contactId, now, category } = message;
  const gate = await proactiveGate(tx, { contactId, now, category });
  const stop = (outcome: ProactiveOutcome, conversationId: string | null): Route => ({
    refusal: { outcome, conversationId },
  });
  if (!gate.ok) return stop(ProactiveOutcome.optOut, null);
  const conversation = await tx.conversation.findFirst({
    where: { contactId },
    orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } },
    select: { id: true },
  });
  if (!conversation) return stop(ProactiveOutcome.noConversation, null);
  const { id } = conversation;
  const locked = await lockConversation(tx, id);
  if (locked?.control !== ConversationControl.ai) return stop(ProactiveOutcome.humanControl, id);
  const { windowExpiresAt, channel } = await tx.conversation.findUniqueOrThrow({
    where: { id },
    select: { windowExpiresAt: true, channel: { select: { kind: true } } },
  });
  const windowOpen = windowExpiresAt !== null && windowExpiresAt > now;
  if (!windowOpen && !(message.template && canTemplate))
    return stop(ProactiveOutcome.windowClosed, id);
  return { conversationId: id, windowOpen, official: channel.kind === ChannelKind.cloud_api };
}

/** The professional hears about it when the message could not go out but a person can act. */
export const tellsProfessional = (outcome: ProactiveOutcome): boolean =>
  outcome === ProactiveOutcome.humanControl || outcome === ProactiveOutcome.windowClosed;
