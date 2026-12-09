import {
  Feature,
  MS_PER_DAY,
  SATISFACTION_BUTTONS,
  SURVEY_ANSWER_HOURS,
  SURVEY_DELAY_HOURS,
  SURVEY_LOOKBACK_DAYS,
  surveyText,
} from '@app/core';
import {
  AppointmentStatus,
  Prisma,
  ScheduledMessageKind,
  ScheduledMessageState,
  type Tx,
} from '@app/db';
import type { WaitlistDeps } from '../waitlist/offer-sweep.ts';
import { ProactiveOutcome, sendProactive } from '../waitlist/proactive.ts';
import { forEachTenantWith } from '../waitlist/tenants.ts';
import { actOnAnswers } from './satisfaction-answer.ts';

// JOR-07 (H-134, spec 03 "Pesquisa de satisfação"): some hours after "Compareceu", one question
// with three options. Same path as the other proactive sends (opt-out gate, AI control). Inside the
// 24 h window only: the MARKETING template `pesquisa_satisfacao` is a draft never submitted to
// Meta, so outside the window the question is skipped (ledger row `cancelled`); nobody is paged
// for it. One per appointment (the ledger row), and one open question per client at a time.

/** Appointments handled per tenant in one run: never a bulk send. */
const MAX_PER_RUN = 5;
const MS_PER_HOUR = 3_600_000;

export type SatisfactionDeps = WaitlistDeps;

export interface SatisfactionResult {
  asked: number;
  answered: number;
}

export async function sweepSatisfaction(deps: SatisfactionDeps): Promise<SatisfactionResult> {
  const result: SatisfactionResult = { asked: 0, answered: 0 };
  await forEachTenantWith(deps, Feature.satisfactionSurvey, async (tenantId) => {
    result.asked += await askTenant(deps, tenantId);
    result.answered += await actOnAnswers(deps, tenantId);
  });
  return result;
}

async function askTenant(deps: SatisfactionDeps, tenantId: string): Promise<number> {
  const { name } = await deps.db.client.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { name: true },
  });
  const due = await deps.db.withTenant(tenantId, (tx) => attended(tx, deps.now));
  let asked = 0;
  for (const appointment of due) {
    const outcome = await deps.db.withTenant(tenantId, (tx) =>
      ask(tx, { deps, tenantId, appointment, businessName: name }),
    );
    if (outcome === ProactiveOutcome.sent) asked += 1;
  }
  return asked;
}

const openSince = (now: Date) => new Date(now.getTime() - SURVEY_ANSWER_HOURS * MS_PER_HOUR);

/** The client has a question still open: a second one would make the answer ambiguous. */
const askedSince = (since: Date): Prisma.ScheduledMessageWhereInput => ({
  kind: ScheduledMessageKind.satisfaction_survey,
  state: ScheduledMessageState.sent,
  sendAt: { gte: since },
});

/** Marked "Compareceu" at least the delay ago but within the lookback; not asked yet. */
function attended(tx: Tx, now: Date) {
  const markedBefore = new Date(now.getTime() - SURVEY_DELAY_HOURS * MS_PER_HOUR);
  const tooOld = new Date(markedBefore.getTime() - SURVEY_LOOKBACK_DAYS * MS_PER_DAY);
  return tx.appointment.findMany({
    where: {
      status: AppointmentStatus.completed,
      updatedAt: { lte: markedBefore, gte: tooOld },
      scheduledMessages: { none: { kind: ScheduledMessageKind.satisfaction_survey } },
      contact: { scheduledMessages: { none: askedSince(openSince(now)) } },
    },
    orderBy: { updatedAt: 'asc' },
    take: MAX_PER_RUN,
    select: { id: true, contactId: true },
  });
}

interface Ask {
  deps: SatisfactionDeps;
  tenantId: string;
  appointment: { id: string; contactId: string };
  businessName: string;
}

async function ask(tx: Tx, { deps, tenantId, appointment, businessName }: Ask) {
  const { id: appointmentId, contactId } = appointment;
  await tx.$queryRaw(
    Prisma.sql`select id from appointments where id = ${appointmentId}::uuid for update`,
  );
  // Read again under the lock: a concurrent sweep, or another visit of this client in this run.
  const already = await tx.scheduledMessage.count({
    where: {
      OR: [
        { appointmentId, kind: ScheduledMessageKind.satisfaction_survey },
        { contactId, ...askedSince(openSince(deps.now)) },
      ],
    },
  });
  if (already > 0) return null;
  const result = await sendProactive(tx, {
    message: {
      tenantId,
      contactId,
      now: deps.now,
      text: surveyText({ businessName, buttons: false }),
      buttons: { titles: SATISFACTION_BUTTONS, text: surveyText({ businessName, buttons: true }) },
    },
    channel: deps.channel,
  });
  const sent = result.outcome === ProactiveOutcome.sent;
  await tx.scheduledMessage.create({
    data: {
      tenantId,
      contactId,
      appointmentId,
      conversationId: result.conversationId,
      kind: ScheduledMessageKind.satisfaction_survey,
      sendAt: deps.now,
      state: sent ? ScheduledMessageState.sent : ScheduledMessageState.cancelled,
    },
  });
  return result.outcome;
}
