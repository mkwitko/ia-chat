import type { Tx } from './index.ts';

// Conversation counts shared by the Results screen (API) and the weekly quality summary (worker).
// Row security limits every query to the tenant. Instants are `created_at` of the rows.

export interface TimeRange {
  start: Date;
  end: Date;
}

interface One {
  n: number;
}

/** Conversations with at least one patient message in the period. */
export async function activeConversations(tx: Tx, { start, end }: TimeRange): Promise<number> {
  const [row] = await tx.$queryRaw<One[]>`
    select count(distinct m.conversation_id)::int as n from messages m
    where m.direction = 'inbound' and not m.imported
      and m.created_at >= ${start} and m.created_at < ${end}`;
  return row?.n ?? 0;
}

/** Of those, the ones the assistant handed to the professional (reason `agent_handoff` or, for an emergency, `safety`) in the period. */
export async function handedOffConversations(tx: Tx, { start, end }: TimeRange): Promise<number> {
  const [row] = await tx.$queryRaw<One[]>`
    select count(distinct a.entity_id)::int as n from audit_log a
    where a.entity = 'conversation' and a.action = 'conversation.control_changed'
      and a.after ->> 'control' = 'human' and a.after ->> 'reason' in ('agent_handoff', 'safety')
      and a.created_at >= ${start} and a.created_at < ${end}
      and exists (select 1 from messages m where m.conversation_id::text = a.entity_id
        and m.direction = 'inbound' and not m.imported
        and m.created_at >= ${start} and m.created_at < ${end})`;
  return row?.n ?? 0;
}

export interface ResponseTime {
  sample: number;
  medianSeconds: number | null;
}

/**
 * Conversations opened in the period (first patient message inside it) that got an answer from
 * the assistant or the professional: seconds from that message to the first answer.
 */
export async function firstResponse(tx: Tx, { start, end }: TimeRange): Promise<ResponseTime> {
  const [row] = await tx.$queryRaw<{ sample: number; median: number | null }[]>`
    select count(*)::int as sample,
      percentile_cont(0.5) within group (order by x.secs) as median
    from (
      select extract(epoch from (r.at - f.at)) as secs
      from (
        select m.conversation_id as id, min(m.created_at) as at from messages m
        where m.direction = 'inbound' and not m.imported group by m.conversation_id
        having min(m.created_at) >= ${start} and min(m.created_at) < ${end}) f
      join lateral (
        select min(o.created_at) as at from messages o
        where o.conversation_id = f.id and o.direction = 'outbound'
          and o.author in ('ai', 'human') and not o.imported and o.created_at > f.at) r on r.at is not null) x`;
  return { sample: row?.sample ?? 0, medianSeconds: row?.median ?? null };
}
