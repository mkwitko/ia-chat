import {
  Feature,
  LEAD_FOLLOW_UP_LOOKBACK_DAYS,
  MS_PER_DAY,
  OPT_OUT_LINE,
  RECOVERY_STAGES,
  parseRecoveryTexts,
  type JourneyStage,
} from '@app/core';
import {
  AppointmentStatus,
  PipelineStage,
  ScheduledMessageKind,
  ScheduledMessageState,
  lockConversation,
  type Tx,
} from '@app/db';
import { NotifyReason } from '../notify/index.ts';
import {
  ProactiveOutcome,
  sendProactive,
  tellsProfessional,
  type ProactiveResult,
} from '../waitlist/proactive.ts';
import type { WaitlistDeps } from '../waitlist/offer-sweep.ts';
import { forEachTenantWith, inSendingHours, isolated } from '../waitlist/tenants.ts';
import { recoveryAllowed, recoveryPlan, type Approved } from './recovery.ts';

// M-10 (spec 11, "Recuperação de lead") and JOR-05 (H-130): a contact who went quiet gets ONE
// message for where they stopped, with the text the owner approved for that reason (or H-44's
// generic one for a lead that never booked). Same path as the other proactive sends (opt-out
// gate, AI control, 24 h window); outside the window no template is approved yet (E-00b), so
// the professional is told. The scheduled_messages rows are the ledger.

export type LeadFollowUpDeps = WaitlistDeps;

/** Messages sent per tenant in one run: this is never a bulk send. */
const MAX_PER_RUN = 5;
/** Candidates read per run; some get nothing (no approved text, sent before). */
// ponytail: a fixed batch; candidates age out of the lookback, so none waits forever.
const BATCH = 50;
const LIVE = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];

export async function sweepLeadFollowUps(deps: LeadFollowUpDeps): Promise<number> {
  let sent = 0;
  await forEachTenantWith(deps, Feature.leadFollowUp, async (tenantId) => {
    if (!(await inSendingHours(deps, tenantId))) return;
    const settings = await deps.db.withTenant(tenantId, (tx) =>
      tx.tenant.findUniqueOrThrow({
        where: { id: tenantId },
        select: { leadFollowUpDays: true, leadFollowUpText: true, recoveryTexts: true },
      }),
    );
    const approved = {
      texts: parseRecoveryTexts(settings.recoveryTexts),
      leadText: settings.leadFollowUpText,
    };
    if (!approved.leadText && Object.keys(approved.texts).length === 0) return;
    const days = settings.leadFollowUpDays;
    const due = await deps.db.withTenant(tenantId, (tx) => quietContacts(tx, { deps, days }));
    sent += await sendSome(deps, { tenantId, due, approved });
  });
  return sent;
}

interface Batch {
  tenantId: string;
  due: Awaited<ReturnType<typeof quietContacts>>;
  approved: Approved;
}

/** Up to MAX_PER_RUN contacts that get something; returns how many messages went out. */
async function sendSome(deps: LeadFollowUpDeps, { tenantId, due, approved }: Batch) {
  let tried = 0;
  let sent = 0;
  for (const target of due) {
    if (tried >= MAX_PER_RUN) break;
    const result = await isolated(
      deps,
      tenantId,
      deps.db.withTenant(tenantId, (tx) => followUp(tx, { deps, tenantId, target, approved })),
    );
    if (!result) continue;
    tried += 1;
    if (result.outcome === ProactiveOutcome.sent) sent += 1;
    if (result.conversationId && tellsProfessional(result.outcome))
      await deps.notify({
        tenantId,
        conversationId: result.conversationId,
        reason: NotifyReason.leadFollowUp,
      });
  }
  return sent;
}

/**
 * Quiet for the wait, no patient message waiting, not marked lost, nothing booked ahead, and
 * not older than the lookback (turning the switch on does not reach back): either at a stage a
 * reason can come from, reached within the lookback, or a lead that never booked (H-44).
 */
function quietContacts(tx: Tx, { deps, days }: { deps: LeadFollowUpDeps; days: number }) {
  const quietSince = new Date(deps.now.getTime() - days * MS_PER_DAY);
  const tooOld = new Date(quietSince.getTime() - LEAD_FOLLOW_UP_LOOKBACK_DAYS * MS_PER_DAY);
  return tx.conversation.findMany({
    where: {
      lastMessageAt: { lte: quietSince },
      pendingSince: null,
      contact: {
        OR: [{ stageOverride: null }, { stageOverride: { not: PipelineStage.lost } }],
        appointments: { none: { status: { in: LIVE }, startsAt: { gt: deps.now } } },
      },
      OR: [
        {
          journeyStage: { in: [...RECOVERY_STAGES] },
          journeyStageAt: { gte: tooOld, lte: quietSince },
        },
        {
          lastMessageAt: { gte: tooOld },
          contact: {
            appointments: { none: {} },
            scheduledMessages: { none: { kind: ScheduledMessageKind.lead_follow_up } },
          },
        },
      ],
    },
    orderBy: { lastMessageAt: 'asc' },
    take: BATCH,
    select: { id: true, contactId: true, journeyStage: true },
  });
}

interface FollowUp {
  deps: LeadFollowUpDeps;
  tenantId: string;
  target: { id: string; contactId: string; journeyStage: JourneyStage | null };
  approved: Approved;
}

async function followUp(
  tx: Tx,
  { deps, tenantId, target, approved }: FollowUp,
): Promise<ProactiveResult | null> {
  const { id: conversationId, contactId } = target;
  const now = deps.now;
  await lockConversation(tx, conversationId); // a concurrent sweep waits, then finds the ledger row
  const plan = await recoveryPlan(tx, { contactId, stage: target.journeyStage, now }, approved);
  if (!plan || !(await recoveryAllowed(tx, { contactId, plan, now }))) return null;
  const result = await sendProactive(tx, {
    // H-269: the system adds how to stop; the owner approves only their own text.
    message: { tenantId, contactId, text: `${plan.text}\n\n${OPT_OUT_LINE}`, now },
    channel: deps.channel,
  });
  await tx.scheduledMessage.create({
    data: {
      tenantId,
      contactId,
      conversationId: result.conversationId ?? conversationId,
      kind: plan.kind,
      recoveryReason: plan.reason,
      sendAt: now,
      state:
        result.outcome === ProactiveOutcome.sent
          ? ScheduledMessageState.sent
          : ScheduledMessageState.cancelled,
    },
  });
  return result;
}
