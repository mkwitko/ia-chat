import type { ChannelSendTemplate } from '@app/channels';
import type { TenantContext } from '../auth/tenant-guard.ts';
import { ReactivationTemplate, reactivationParams, renderTemplate } from '@app/core';
import {
  ChannelKind,
  ConversationControl,
  MessageAuthor,
  MessageCategory,
  lockConversation,
  proactiveGate,
  reactivationCandidates,
  recordOutbound,
  type Tx,
} from '@app/db';

// H-57: sends ONE reactivation template to one client, after the owner picked them on the review
// screen. Opt-out, marketing opt-in, future appointment and cooldown are checked again here, under
// the conversation lock, so a double tap or a stale list never sends two.

export const ReactivationOutcome = {
  sent: 'sent',
  /** Opted out, no marketing opt-in, visited again, booked, or already sent recently. */
  notEligible: 'not_eligible',
  noConversation: 'no_conversation',
  /** The professional holds the conversation (send lock). */
  humanControl: 'human_control',
  /** The QR code connection never sends marketing (spec 03). */
  channelBlocked: 'channel_blocked',
  /** The channel or Meta refused (no token, template not approved). Nothing was recorded. */
  failed: 'failed',
} as const;
export type ReactivationOutcome = (typeof ReactivationOutcome)[keyof typeof ReactivationOutcome];

export interface ReactivationSendInput {
  tenantId: string;
  contactId: string;
  businessName: string;
  inactiveDays: number;
  now: Date;
  sendTemplate: ChannelSendTemplate;
}

export async function sendReactivation(
  tx: Tx,
  input: ReactivationSendInput,
): Promise<ReactivationOutcome> {
  const { tenantId, contactId, now } = input;
  const conversation = await tx.conversation.findFirst({
    where: { contactId },
    orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } },
    select: { id: true, channel: { select: { kind: true } } },
  });
  if (!conversation) return ReactivationOutcome.noConversation;
  if (conversation.channel.kind !== ChannelKind.cloud_api)
    return ReactivationOutcome.channelBlocked;
  const locked = await lockConversation(tx, conversation.id);
  if (locked?.control !== ConversationControl.ai) return ReactivationOutcome.humanControl;
  const [candidate] = await reactivationCandidates(tx, { ...input, now });
  const gate = await proactiveGate(tx, { contactId, now, category: MessageCategory.marketing });
  if (!candidate || !gate.ok) return ReactivationOutcome.notEligible;
  const params = reactivationParams({
    contactName: candidate.name,
    businessName: input.businessName,
  });
  const sent = await trySend(input, { conversationId: conversation.id, tx, params });
  if (!sent) return ReactivationOutcome.failed;
  await recordOutbound(tx, {
    tenantId,
    conversationId: conversation.id,
    author: MessageAuthor.system,
    text: renderTemplate(ReactivationTemplate, params),
    providerMessageId: sent.providerMessageId,
  });
  await tx.reactivationSend.create({
    data: { tenantId, contactId, providerMessageId: sent.providerMessageId },
  });
  return ReactivationOutcome.sent;
}

async function trySend(
  input: ReactivationSendInput,
  target: { tx: Tx; conversationId: string; params: string[] },
): Promise<{ providerMessageId: string } | null> {
  try {
    return await input.sendTemplate(target.tx, {
      conversationId: target.conversationId,
      template: ReactivationTemplate,
      vars: target.params,
    });
  } catch {
    return null; // The cause (no token, template not approved) is the operator's: the owner is told in general terms.
  }
}

type Counts = Record<ReactivationOutcome, number>;

const emptyCounts = (): Counts => ({
  [ReactivationOutcome.sent]: 0,
  [ReactivationOutcome.notEligible]: 0,
  [ReactivationOutcome.noConversation]: 0,
  [ReactivationOutcome.humanControl]: 0,
  [ReactivationOutcome.channelBlocked]: 0,
  [ReactivationOutcome.failed]: 0,
});

/** One client per transaction, one after the other: a failure never undoes the ones already sent. */
export async function sendBatch(
  tenant: TenantContext,
  batch: { contactIds: string[]; sendTemplate: ChannelSendTemplate },
): Promise<Counts> {
  const { tenantId } = tenant;
  const settings = await tenant.withTenant((tx) =>
    tx.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { name: true, reactivationDays: true },
    }),
  );
  const counts = emptyCounts();
  for (const contactId of batch.contactIds) {
    const outcome = await tenant.withTenant((tx) =>
      sendReactivation(tx, {
        tenantId,
        contactId,
        businessName: settings.name,
        inactiveDays: settings.reactivationDays,
        now: new Date(),
        sendTemplate: batch.sendTemplate,
      }),
    );
    counts[outcome] += 1;
  }
  return counts;
}
