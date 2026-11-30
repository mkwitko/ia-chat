import { MS_PER_DAY, REACTIVATION_COOLDOWN_DAYS, REACTIVATION_LIST_LIMIT } from '@app/core';
import { Prisma } from '../../generated/prisma/client.ts';
import type { Tx } from '../index.ts';

// H-57: who the owner may be offered for reactivation. The same query answers the list and the
// re-check at send time (`contactId`), so the two never disagree.

export interface ReactivationCandidate {
  contactId: string;
  name: string | null;
  lastVisitAt: Date;
}

export interface CandidateQuery {
  now: Date;
  /** Days without an attended visit (tenant setting). */
  inactiveDays: number;
  /** Re-check of one client at send time. */
  contactId?: string | undefined;
}

/**
 * Attended before the cutoff and not since, with a recorded marketing opt-in, no opt-out of
 * everything, no future appointment, no reactivation within the cooldown. Oldest visit first.
 * "Compareceu" is `appointments.status = completed`.
 */
export async function reactivationCandidates(
  tx: Tx,
  query: CandidateQuery,
): Promise<ReactivationCandidate[]> {
  const { now, inactiveDays, contactId } = query;
  const visitCutoff = new Date(now.getTime() - inactiveDays * MS_PER_DAY);
  const sentCutoff = new Date(now.getTime() - REACTIVATION_COOLDOWN_DAYS * MS_PER_DAY);
  const only = contactId ? Prisma.sql`and c.id = ${contactId}::uuid` : Prisma.empty;
  const rows = await tx.$queryRaw<{ contactId: string; name: string | null; lastVisitAt: Date }[]>`
    select c.id as "contactId", c.name, v."lastVisitAt"
    from contacts c
    join lateral (
      select max(ap.starts_at) as "lastVisitAt" from appointments ap
      where ap.contact_id = c.id and ap.status = 'completed') v on v."lastVisitAt" is not null
    where v."lastVisitAt" < ${visitCutoff}
      and c.opt_out_at is null
      and coalesce((select e.kind from consent_events e
        where e.contact_id = c.id and e.category = 'all'
        order by e.created_at desc, e.id desc limit 1), 'opt_in') <> 'opt_out'
      and (select e.kind from consent_events e
        where e.contact_id = c.id and e.category = 'marketing'
        order by e.created_at desc, e.id desc limit 1) = 'opt_in'
      and not exists (select 1 from appointments f where f.contact_id = c.id
        and f.status in ('scheduled', 'confirmed') and f.starts_at > ${now})
      and not exists (select 1 from reactivation_sends r where r.contact_id = c.id
        and r.created_at > ${sentCutoff})
      ${only}
    order by v."lastVisitAt" asc
    limit ${REACTIVATION_LIST_LIMIT}`;
  return rows;
}
