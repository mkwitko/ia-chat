import { MS_PER_DAY, anamnesisLinkText, anamnesisUrl } from '@app/core';
import {
  AnamnesisTrigger,
  AppointmentStatus,
  PaymentStatus,
  Prisma,
  createAnamnesisForm,
  type Tx,
} from '@app/db';
import type { WaitlistDeps } from '../waitlist/offer-sweep.ts';
import { ProactiveOutcome, sendProactive } from '../waitlist/proactive.ts';
import { forEachTenant } from '../waitlist/tenants.ts';

// H-81 (spec 06 "Anamnese"): with the questionnaire on and set to "after the first booking", one
// message with the link goes out once per client, after a booking with no deposit waiting, when
// the client has never been seen. Same path as the other proactive sends (opt-out gate, AI
// control, 24 h window). The text is fixed in code; the answers never pass through the chat.

const MAX_PER_RUN = 5;
/** Bookings older than this are left alone: turning the questionnaire on reaches back one day. */
const LOOKBACK_MS = MS_PER_DAY;
const LIVE = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];

export type AnamnesisLinkDeps = WaitlistDeps & { webOrigin: string };

export async function sweepAnamnesisLinks(deps: AnamnesisLinkDeps): Promise<number> {
  let sent = 0;
  await forEachTenant(deps, {}, async (tenantId) => {
    const settings = await deps.db.withTenant(tenantId, (tx) =>
      tx.anamnesisSettings.findUnique({ where: { tenantId } }),
    );
    if (!settings?.enabled || settings.trigger !== AnamnesisTrigger.after_first_booking) return;
    const due = await deps.db.withTenant(tenantId, (tx) => firstBookings(tx, deps.now));
    for (const appointment of due) {
      const outcome = await deps.db.withTenant(tenantId, (tx) =>
        ask(tx, { deps, tenantId, appointment }),
      );
      if (outcome === ProactiveOutcome.sent) sent += 1;
    }
  });
  return sent;
}

/** A client who was never seen and never got a link: no visit attended, no earlier form. */
const firstTimer: Prisma.ContactWhereInput = {
  anamnesisForms: { none: {} },
  appointments: { none: { status: AppointmentStatus.completed } },
};

function firstBookings(tx: Tx, now: Date) {
  return tx.appointment.findMany({
    where: {
      status: { in: LIVE },
      startsAt: { gt: now },
      createdAt: { gte: new Date(now.getTime() - LOOKBACK_MS) },
      payments: { none: { status: PaymentStatus.pending } },
      contact: firstTimer,
    },
    orderBy: { createdAt: 'asc' },
    take: MAX_PER_RUN,
    select: { id: true, contactId: true },
  });
}

interface Ask {
  deps: AnamnesisLinkDeps;
  tenantId: string;
  appointment: { id: string; contactId: string };
}

async function ask(tx: Tx, { deps, tenantId, appointment }: Ask) {
  const { id: appointmentId, contactId } = appointment;
  await tx.$queryRaw(Prisma.sql`select id from contacts where id = ${contactId}::uuid for update`);
  // Read again under the lock: a concurrent sweep, or another booking of this client in this run.
  if ((await tx.anamnesisForm.count({ where: { contactId } })) > 0) return null;
  const form = await createAnamnesisForm(tx, { tenantId, contactId, appointmentId, now: deps.now });
  if (!form) return null;
  const { name } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { name: true },
  });
  const text = anamnesisLinkText(name, anamnesisUrl(deps.webOrigin, form.token));
  const result = await sendProactive(tx, {
    message: { tenantId, contactId, text, now: deps.now },
    channel: deps.channel,
  });
  // The row is the ledger either way: one link per client. Not sent = the professional can make one.
  if (result.outcome === ProactiveOutcome.sent)
    await tx.anamnesisForm.update({ where: { id: form.id }, data: { sentAt: deps.now } });
  return result.outcome;
}
