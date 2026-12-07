import { renderTemplate, type MessageTemplate } from '@app/core';
import {
  ChannelKind,
  ConversationControl,
  MessageAuthor,
  MessageCategory,
  lockConversation,
  proactiveGate,
  recordOutbound,
  type Tx,
} from '@app/db';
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
  /** Marketing never goes through the QR code connection (spec 03). */
  channelBlocked: 'channel_blocked',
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
  /**
   * H-104: a marketing message (return alert). Needs the recorded marketing opt-in (H-57), the
   * official channel, and outside the 24 h window goes as this approved template.
   */
  marketing?: { template: MessageTemplate; params: string[] } | undefined;
}

type Channel = Pick<ReminderChannel, 'send'> & Partial<Pick<ReminderChannel, 'sendTemplate'>>;

export async function sendProactive(
  tx: Tx,
  { message, channel }: { message: ProactiveMessage; channel: Channel },
): Promise<ProactiveResult> {
  const route = await routeOf(tx, { message, canTemplate: Boolean(channel.sendTemplate) });
  if ('refusal' in route) return route.refusal;
  const { conversationId, windowOpen } = route;
  const { tenantId, marketing } = message;
  const template = !windowOpen ? marketing : undefined;
  const text = template ? renderTemplate(template.template, template.params) : message.text;
  const { providerMessageId } =
    template && channel.sendTemplate
      ? await channel.sendTemplate(tx, {
          conversationId,
          template: template.template,
          vars: template.params,
        })
      : await channel.send(tx, { conversationId, text });
  await recordOutbound(tx, {
    tenantId,
    conversationId,
    author: MessageAuthor.system,
    text,
    providerMessageId,
  });
  return { outcome: ProactiveOutcome.sent, conversationId };
}

type Route = { refusal: ProactiveResult } | { conversationId: string; windowOpen: boolean };

/** The gate, the conversation, the send lock and the window: everything before the send. */
async function routeOf(
  tx: Tx,
  { message, canTemplate }: { message: ProactiveMessage; canTemplate: boolean },
): Promise<Route> {
  const { contactId, now, marketing } = message;
  const category = marketing ? MessageCategory.marketing : undefined;
  const gate = await proactiveGate(tx, { contactId, now, category });
  const stop = (outcome: ProactiveOutcome, conversationId: string | null): Route => ({
    refusal: { outcome, conversationId },
  });
  if (!gate.ok) return stop(ProactiveOutcome.optOut, null);
  const conversation = await tx.conversation.findFirst({
    where: { contactId },
    orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } },
    select: { id: true, channel: { select: { kind: true } } },
  });
  if (!conversation) return stop(ProactiveOutcome.noConversation, null);
  const { id } = conversation;
  if (marketing && conversation.channel.kind !== ChannelKind.cloud_api)
    return stop(ProactiveOutcome.channelBlocked, id);
  const locked = await lockConversation(tx, id);
  if (locked?.control !== ConversationControl.ai) return stop(ProactiveOutcome.humanControl, id);
  const { windowExpiresAt } = await tx.conversation.findUniqueOrThrow({
    where: { id },
    select: { windowExpiresAt: true },
  });
  const windowOpen = windowExpiresAt !== null && windowExpiresAt > now;
  if (!windowOpen && !(marketing && canTemplate)) return stop(ProactiveOutcome.windowClosed, id);
  return { conversationId: id, windowOpen };
}

/** The professional hears about it when the message could not go out but a person can act. */
export const tellsProfessional = (outcome: ProactiveOutcome): boolean =>
  outcome === ProactiveOutcome.humanControl || outcome === ProactiveOutcome.windowClosed;
