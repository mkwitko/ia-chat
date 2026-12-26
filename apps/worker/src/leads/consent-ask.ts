import {
  CONSENT_ASK_DELAY_HOURS,
  CONSENT_ASK_LOOKBACK_DAYS,
  CONSENT_BUTTONS,
  Feature,
  MS_PER_DAY,
  consentAskText,
} from '@app/core';
import {
  AppointmentStatus,
  ConsentCategory,
  Prisma,
  ScheduledMessageKind,
  ScheduledMessageState,
  featureEnabled,
  type Tx,
} from '@app/db';
import type { WaitlistDeps } from '../waitlist/offer-sweep.ts';
import { ProactiveOutcome, sendProactive } from '../waitlist/proactive.ts';
import { forEachTenant, inSendingHours, isolated } from '../waitlist/tenants.ts';
import { openSince, surveyAskedSince } from './satisfaction.ts';

// H-269 (owner, 26/12/2026): return invitations and review requests need the client's agreement.
// Some hours after "Compareceu", one question asks for it, once in the client's life, and only
// where one of the two messages is on. Inside the 24 h window only (no template): a visit whose
// question could not go leaves a `cancelled` row, and the next visit tries again. The answer is
// read by code on arrival (inbound/consent.ts).

/** Appointments handled per tenant in one run: never a bulk send. */
const MAX_PER_RUN = 5;
const MS_PER_HOUR = 3_600_000;

export async function sweepConsentAsks(deps: WaitlistDeps): Promise<number> {
  let asked = 0;
  await forEachTenant(deps, {}, async (tenantId) => {
    if (!(await usesReturnMessages(deps, tenantId))) return;
    if (!(await inSendingHours(deps, tenantId))) return;
    const due = await deps.db.withTenant(tenantId, (tx) => attended(tx, deps.now));
    for (const appointment of due) {
      const input = { deps, tenantId, appointment };
      const run = deps.db.withTenant(tenantId, (tx) => ask(tx, input));
      if ((await isolated(deps, tenantId, run)) === ProactiveOutcome.sent) asked += 1;
    }
  });
  return asked;
}

const usesReturnMessages = async ({ db }: WaitlistDeps, tenantId: string): Promise<boolean> =>
  (await featureEnabled(db, tenantId, Feature.returnAlert)) ||
  (await featureEnabled(db, tenantId, Feature.reviewRequest));

/** Never answered about these messages, never asked, and no satisfaction question still open. */
const undecided = (now: Date): Prisma.ContactWhereInput => ({
  optOutAt: null,
  consentEvents: { none: { category: ConsentCategory.marketing } },
  scheduledMessages: {
    none: {
      kind: ScheduledMessageKind.consent_ask,
      state: ScheduledMessageState.sent,
    },
  },
  NOT: { appointments: { some: openSurvey(now) } },
});

const openSurvey = (now: Date): Prisma.AppointmentWhereInput => ({
  satisfaction: { none: {} },
  scheduledMessages: { some: surveyAskedSince(openSince(now)) },
});

/** Marked "Compareceu" at least the delay ago but within the lookback; not tried yet. */
function attended(tx: Tx, now: Date) {
  const markedBefore = new Date(now.getTime() - CONSENT_ASK_DELAY_HOURS * MS_PER_HOUR);
  const tooOld = new Date(markedBefore.getTime() - CONSENT_ASK_LOOKBACK_DAYS * MS_PER_DAY);
  return tx.appointment.findMany({
    where: {
      status: AppointmentStatus.completed,
      updatedAt: { lte: markedBefore, gte: tooOld },
      startsAt: { gte: tooOld },
      scheduledMessages: { none: { kind: ScheduledMessageKind.consent_ask } },
      contact: undecided(now),
    },
    orderBy: { updatedAt: 'asc' },
    take: MAX_PER_RUN,
    select: { id: true, contactId: true },
  });
}

interface Ask {
  deps: WaitlistDeps;
  tenantId: string;
  appointment: { id: string; contactId: string };
}

async function ask(tx: Tx, { deps, tenantId, appointment }: Ask) {
  const { id: appointmentId, contactId } = appointment;
  // The contact, not the visit: two visits of one client must not ask twice.
  await tx.$queryRaw(Prisma.sql`select id from contacts where id = ${contactId}::uuid for update`);
  const contact = await tx.contact.findFirst({
    where: { id: contactId, ...undecided(deps.now) },
    select: { name: true, tenant: { select: { name: true } } },
  });
  if (!contact) return null;
  const shown = { contactName: contact.name, businessName: contact.tenant.name };
  const { outcome, conversationId } = await sendProactive(tx, {
    message: {
      tenantId,
      contactId,
      now: deps.now,
      text: consentAskText({ ...shown, buttons: false }),
      buttons: { titles: CONSENT_BUTTONS, text: consentAskText({ ...shown, buttons: true }) },
    },
    channel: deps.channel,
  });
  const sent = outcome === ProactiveOutcome.sent;
  await tx.scheduledMessage.create({
    data: {
      ...{ tenantId, contactId, appointmentId, conversationId },
      kind: ScheduledMessageKind.consent_ask,
      sendAt: deps.now,
      state: sent ? ScheduledMessageState.sent : ScheduledMessageState.cancelled,
    },
  });
  return outcome;
}
