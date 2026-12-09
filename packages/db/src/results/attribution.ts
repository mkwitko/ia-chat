import type { Tx } from '../index.ts';
import type { Range } from './recovered.ts';

// VEN-03 (H-161): value the product can claim beyond "dinheiro recuperado", counted apart from it.
// (a) appointments created from a waitlist offer the client accepted (same contact, service and
// instant as the offer); (b) completed appointments created within 14 days after a re-engagement
// message (lead_follow_up, recovery, return_alert, sent) to the same contact. Each appointment
// counts once, the waitlist first. Valued at the service price. Row security limits the tenant.

export const ATTRIBUTION_WINDOW_DAYS = 14;

export interface Attributed {
  count: number;
  valueCents: number;
}

export interface ValueAttribution {
  waitlist: Attributed;
  returned: Attributed;
}

const Source = { waitlist: 'waitlist', returned: 'returned' } as const;

interface Row {
  source: (typeof Source)[keyof typeof Source];
  count: number;
  cents: number;
}

export async function valueAttribution(
  tx: Tx,
  { range }: { range: Range },
): Promise<ValueAttribution> {
  const rows = await tx.$queryRaw<Row[]>`
    select source, count(*)::int as count, coalesce(sum(price_cents), 0)::int as cents from (
      select s.price_cents, case
        when a.status not in ('cancelled', 'no_show') and exists (
          select 1 from slot_offers o join slot_waitlist_entries e on e.id = o.entry_id
          where o.state = 'accepted' and o.starts_at = a.starts_at
            and e.contact_id = a.contact_id and e.service_id = a.service_id) then 'waitlist'
        when a.status = 'completed' and exists (
          select 1 from scheduled_messages m
          where m.contact_id = a.contact_id and m.state = 'sent'
            and m.kind in ('lead_follow_up', 'recovery', 'return_alert')
            and m.send_at <= a.created_at
            and a.created_at <= m.send_at + make_interval(days => ${ATTRIBUTION_WINDOW_DAYS})
        ) then 'returned' end as source
      from appointments a join services s on s.id = a.service_id
      where a.created_at >= ${range.start} and a.created_at < ${range.end}) x
    where source is not null group by source`;
  const figure = (source: Row['source']): Attributed => {
    const row = rows.find((r) => r.source === source);
    return { count: row?.count ?? 0, valueCents: row?.cents ?? 0 };
  };
  return { waitlist: figure(Source.waitlist), returned: figure(Source.returned) };
}
