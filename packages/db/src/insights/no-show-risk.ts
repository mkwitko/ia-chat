import { MS_PER_DAY, noShowRiskReasons, type RiskReason } from '@app/core';
import type { Tx } from '../index.ts';

// JOR-06 (H-132): "Vale confirmar por telefone" on Início. Plain rules over rows (`noShowRiskReasons`);
// the list only reads: it never changes an appointment, blocks a time or charges anyone.

/** Unconfirmed bookings in this many days ahead are checked. */
export const CALL_DAYS = 2;

interface RiskRow {
  id: string;
  startsAt: Date;
  createdAt: Date;
  contactId: string;
  patientName: string | null;
  phone: string | null;
  serviceName: string;
  firstEver: boolean;
  hadNoShow: boolean;
  reschedules: number;
  reminderUnanswered: boolean;
}

export interface CallItem {
  id: string;
  startsAt: Date;
  contactId: string;
  patientName: string | null;
  phone: string | null;
  serviceName: string;
  reasons: RiskReason[];
}

/** Unconfirmed bookings of the next days with at least one risk signal, soonest first. */
export async function worthACall(tx: Tx, now: Date): Promise<CallItem[]> {
  const until = new Date(now.getTime() + CALL_DAYS * MS_PER_DAY);
  const rows = await tx.$queryRaw<RiskRow[]>`
    select a.id, a.starts_at as "startsAt", a.created_at as "createdAt", a.contact_id as "contactId",
      coalesce(k.name, k.phone_e164) as "patientName", k.phone_e164 as phone, s.name as "serviceName",
      not exists (select 1 from appointments o where o.contact_id = a.contact_id
        and o.id <> a.id and o.status <> 'cancelled') as "firstEver",
      exists (select 1 from appointments o where o.contact_id = a.contact_id
        and o.status = 'no_show') as "hadNoShow",
      (with recursive back(id) as (
          select a.rescheduled_from_id
          union all
          select p.rescheduled_from_id from appointments p join back on p.id = back.id)
        select count(id)::int from back) as reschedules,
      exists (select 1 from scheduled_messages r where r.appointment_id = a.id
        and r.kind in ('reminder', 'risk_reminder') and r.state = 'sent' and r.send_at <= ${now}
        and not exists (select 1 from messages m join conversations v on v.id = m.conversation_id
          where v.contact_id = a.contact_id and m.direction = 'inbound' and m.created_at > r.send_at))
        as "reminderUnanswered"
    from appointments a
    join contacts k on k.id = a.contact_id
    join services s on s.id = a.service_id
    where a.status = 'scheduled' and a.starts_at > ${now} and a.starts_at < ${until}
    order by a.starts_at asc`;
  return rows
    .map((one) => ({
      id: one.id,
      startsAt: one.startsAt,
      contactId: one.contactId,
      patientName: one.patientName,
      phone: one.phone,
      serviceName: one.serviceName,
      // The lead time counts from when the booking was made.
      reasons: noShowRiskReasons({ ...one, now: one.createdAt }),
    }))
    .filter((item) => item.reasons.length > 0);
}
