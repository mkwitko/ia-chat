import type { Tx } from '@app/db';
import type { Range } from '../period.ts';

// Aggregates the Results screen needs that Prisma cannot express. Row security limits every
// query to the tenant. Instants are `created_at` of the rows.

interface One {
  n: number;
}

/** Spec 11, metric 3: contacts created in the period that wrote at least once (imported history does not count). */
export async function newConversations(tx: Tx, { start, end }: Range): Promise<number> {
  const [row] = await tx.$queryRaw<One[]>`
    select count(*)::int as n from contacts c
    where c.created_at >= ${start} and c.created_at < ${end}
      and exists (select 1 from messages m join conversations v on v.id = m.conversation_id
        where v.contact_id = c.id and m.direction = 'inbound' and not m.imported)`;
  return row?.n ?? 0;
}

/** The same contacts as `newConversations`, by origin: the origin list always adds up to the count. */
export async function newConversationsByOrigin(
  tx: Tx,
  { start, end }: Range,
): Promise<{ origin: string; count: number }[]> {
  return tx.$queryRaw<{ origin: string; count: number }[]>`
    select c.origin::text as origin, count(*)::int as count from contacts c
    where c.created_at >= ${start} and c.created_at < ${end}
      and exists (select 1 from messages m join conversations v on v.id = m.conversation_id
        where v.contact_id = c.id and m.direction = 'inbound' and not m.imported)
    group by c.origin order by count desc, origin`;
}

/**
 * H-110: what the new contacts answered to "como conheceu o consultório" (their own words, a
 * closed list); contacts that did not answer are not counted, so this is not a split of the total.
 */
export async function newConversationsByHeardFrom(
  tx: Tx,
  { start, end }: Range,
): Promise<{ heardFrom: string; count: number }[]> {
  return tx.$queryRaw<{ heardFrom: string; count: number }[]>`
    select c.heard_from::text as "heardFrom", count(*)::int as count from contacts c
    where c.created_at >= ${start} and c.created_at < ${end} and c.heard_from is not null
    group by c.heard_from order by count desc, "heardFrom"`;
}

/**
 * Contacts that were "não agendou" and then booked in the period: a booking entry in the history
 * preceded by a "não agendou" entry with no booking in between.
 */
export async function recoveredContacts(tx: Tx, { start, end }: Range): Promise<number> {
  const [row] = await tx.$queryRaw<One[]>`
    select count(distinct b.contact_id)::int as n from contact_stage_events b
    where b.to_stage = 'booked' and b.created_at >= ${start} and b.created_at < ${end}
      and exists (select 1 from contact_stage_events n
        where n.contact_id = b.contact_id and n.to_stage = 'not_booked' and n.created_at < b.created_at
          and not exists (select 1 from contact_stage_events x
            where x.contact_id = b.contact_id and x.to_stage in ('booked', 'attended')
              and x.created_at > n.created_at and x.created_at < b.created_at))`;
  return row?.n ?? 0;
}

/** Appointments created in the period for a contact who had already been attended before. */
export async function repeatBookings(tx: Tx, { start, end }: Range): Promise<number> {
  const [row] = await tx.$queryRaw<One[]>`
    select count(*)::int as n from appointments a
    where a.created_at >= ${start} and a.created_at < ${end} and a.status <> 'cancelled'
      and exists (select 1 from appointments p where p.contact_id = a.contact_id
        and p.status = 'completed' and p.starts_at < a.created_at)`;
  return row?.n ?? 0;
}
