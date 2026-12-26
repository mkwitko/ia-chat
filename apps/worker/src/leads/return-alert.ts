import {
  AutoMessageKind,
  Feature,
  RETURN_LOOKBACK_DAYS,
  ReturnAlertTemplate,
  readAutoMessages,
  renderAutoMessage,
  returnAlertParams,
} from '@app/core';
import {
  emitJourneyEvent,
  JourneyEventKind,
  JourneySource,
  MessageCategory,
  Prisma,
  resolveTemplate,
  ScheduledMessageKind,
  ScheduledMessageState,
  type Tx,
} from '@app/db';
import { AlertEvent } from '@app/observability';
import type { ReminderChannel } from '../reminders/deliver.ts';
import type { WaitlistDeps } from '../waitlist/offer-sweep.ts';
import { ProactiveOutcome, sendProactive } from '../waitlist/proactive.ts';
import { forEachTenantWith, inSendingHours } from '../waitlist/tenants.ts';

// H-104 (spec 03, "Alerta de retorno"): N days after the last attended appointment of a service
// the client gets ONE invitation to book again, if they agreed to it (H-269, owner, 26/12/2026):
// opt-in, opt-out gate and AI control, any channel; inside the 24 h window as text,
// outside as the approved UTILITY template. H-135: a finished package uses its own interval, else the business one (tenants.return_after_days). The ledger row (kind return_alert, on the appointment) keeps it to one per
// cycle: a client who booked meanwhile is never a candidate, and a new visit starts a new cycle.

/** Appointments handled per tenant in one run: never a bulk send. */
const MAX_PER_RUN = 5;
const SEND_FAILED = 'return_alert_send';

/** The template channel too: outside the 24 h window the alert goes as an approved template. */
export type ReturnAlertDeps = Omit<WaitlistDeps, 'channel'> & { channel: ReminderChannel };

interface Due {
  appointmentId: string;
  contactId: string;
  contactName: string | null;
  serviceName: string;
}

export async function sweepReturnAlerts(deps: ReturnAlertDeps): Promise<number> {
  let sent = 0;
  await forEachTenantWith(deps, Feature.returnAlert, async (tenantId) => {
    if (!(await inSendingHours(deps, tenantId))) return;
    const due = await deps.db.withTenant(tenantId, (tx) => dueAlerts(tx, deps.now));
    const { name, autoMessages } = await deps.db.client.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { name: true, autoMessages: true },
    });
    const custom = readAutoMessages(autoMessages).returnAlert;
    for (const item of due) {
      const outcome = await deps.db.withTenant(tenantId, (tx) =>
        alert(tx, { deps, tenantId, business: { name, custom }, item }),
      );
      if (outcome === ProactiveOutcome.sent) sent += 1;
    }
  });
  return sent;
}

/**
 * H-135: the appointment that used the last session of a package with the professional's
 * interval (all sessions used, no later session of it). That interval wins over the service's.
 */
const packageInterval = Prisma.sql`
  select k.return_after_days as days from package_entries e
  join client_packages k on k.id = e.package_id and k.return_after_days is not null
  where e.appointment_id = a.id and e.delta > 0
    and (select sum(u.delta) from package_entries u where u.package_id = k.id) >= k.sessions
    and not exists (select 1 from package_entries l join appointments la on la.id = l.appointment_id
      where l.package_id = k.id and l.delta > 0 and la.starts_at > a.starts_at)
  limit 1`;

/**
 * Attended at least N days ago (N from the finished package, else from the business) (not more than the lookback beyond that), and the last attended
 * visit of that service; no live future appointment; agreed to return messages (H-269) and no opt-out; not alerted yet.
 */
function dueAlerts(tx: Tx, now: Date): Promise<Due[]> {
  return tx.$queryRaw<Due[]>(Prisma.sql`
    select a.id as "appointmentId", a.contact_id as "contactId", c.name as "contactName",
      s.name as "serviceName"
    from appointments a
    join services s on s.id = a.service_id
    join contacts c on c.id = a.contact_id
    join tenants t on t.id = a.tenant_id
    left join lateral (${packageInterval}) p on true
    cross join lateral (select coalesce(p.days, t.return_after_days) as days) r
    where a.status = 'completed' and r.days is not null
      and a.starts_at <= ${now}::timestamptz - make_interval(days => r.days)
      and a.starts_at >= ${now}::timestamptz - make_interval(days => r.days + ${RETURN_LOOKBACK_DAYS})
      and not exists (select 1 from appointments l where l.contact_id = a.contact_id
        and l.service_id = a.service_id and l.status = 'completed' and l.starts_at > a.starts_at)
      and not exists (select 1 from appointments f where f.contact_id = a.contact_id
        and f.status in ('scheduled', 'confirmed') and f.starts_at > ${now})
      and not exists (select 1 from scheduled_messages m where m.appointment_id = a.id
        and m.kind = 'return_alert')
      and c.opt_out_at is null
      and (select e.kind from consent_events e where e.contact_id = c.id
        and e.category = 'marketing' order by e.created_at desc, e.id desc limit 1) = 'opt_in'
      and coalesce((select e.kind from consent_events e where e.contact_id = c.id
        and e.category = 'all' order by e.created_at desc, e.id desc limit 1), 'opt_in') <> 'opt_out'
    order by a.starts_at asc
    limit ${MAX_PER_RUN}`);
}

interface Ask {
  deps: ReturnAlertDeps;
  tenantId: string;
  /** H-212: the business name and its own text for the message inside the 24 h window. */
  business: { name: string; custom: string | undefined };
  item: Due;
}

async function alert(tx: Tx, { deps, tenantId, business, item }: Ask) {
  const { appointmentId, contactId } = item;
  const category = MessageCategory.marketing;
  await tx.$queryRaw(
    Prisma.sql`select id from appointments where id = ${appointmentId}::uuid for update`,
  );
  // Read again under the lock: a concurrent sweep may have sent it already.
  const already = await tx.scheduledMessage.count({
    where: { appointmentId, kind: ScheduledMessageKind.return_alert },
  });
  if (already > 0) return null;
  const params = returnAlertParams({ ...item, businessName: business.name });
  const values = { nome: params[0], servico: item.serviceName, consultorio: business.name };
  // H-214: the approved version the business wrote, else the signup template.
  const template = await resolveTemplate(tx, { template: ReturnAlertTemplate, params, values });
  const text = renderAutoMessage({
    kind: AutoMessageKind.returnAlert,
    custom: business.custom,
    values,
  });
  const result = await sendProactive(tx, {
    message: { ...{ tenantId, contactId, text, template }, now: deps.now, category },
    channel: deps.channel,
  }).catch((error: unknown) => {
    deps.alert(AlertEvent.jobFailed, { tenantId, code: SEND_FAILED }, error);
    return null;
  });
  await tx.scheduledMessage.create({
    data: {
      ...{ tenantId, contactId, appointmentId },
      conversationId: result?.conversationId ?? null,
      kind: ScheduledMessageKind.return_alert,
      templateName: template.template.name,
      sendAt: deps.now,
      state: ledgerState(result?.outcome),
    },
  });
  const due = { kind: JourneyEventKind.follow_up_due, source: JourneySource.system };
  await emitJourneyEvent(tx, { tenantId, contactId, ...due, refId: appointmentId, now: deps.now });
  return result?.outcome ?? null;
}

function ledgerState(outcome: ProactiveOutcome | undefined): ScheduledMessageState {
  if (outcome === ProactiveOutcome.sent) return ScheduledMessageState.sent;
  if (!outcome || outcome === ProactiveOutcome.failed) return ScheduledMessageState.failed;
  return ScheduledMessageState.cancelled;
}
