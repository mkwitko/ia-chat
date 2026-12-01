import { Prisma } from '../generated/prisma/client.ts';
import { ControlReason } from './conversation/control.ts';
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

/** Why the professional ended up with a conversation (spec 11, metric 5): urgency, a hand-off by the assistant, or taking over (panel or phone). */
const WITH_YOU_REASONS: string[] = [
  ControlReason.safety,
  ControlReason.agentHandoff,
  ControlReason.dashboard,
  ControlReason.ownerEcho,
];

/**
 * Of the active conversations, the ones the professional had a hand in during the period
 * (spec 11, metric 5, 30/11/2026): control went to them (audit, or the conversation's current
 * state when that change falls in the period), they wrote (an edited draft included), or they
 * approved a draft of the assistant.
 */
export async function withYouConversations(tx: Tx, range: TimeRange): Promise<number> {
  const { start, end } = range;
  const [row] = await tx.$queryRaw<One[]>`
    select count(*)::int as n from conversations c
    where exists (select 1 from messages m where m.conversation_id = c.id
        and m.direction = 'inbound' and not m.imported
        and m.created_at >= ${start} and m.created_at < ${end})
      and ${touchedByYou(range)}`;
  return row?.n ?? 0;
}

/** Conversation `c` had the professional during the period (metric 5's paths; metric 4 reuses it). */
export function touchedByYou({ start, end }: TimeRange): Prisma.Sql {
  return Prisma.sql`(
        exists (select 1 from audit_log a where a.entity = 'conversation'
          and a.action = 'conversation.control_changed' and a.entity_id = c.id::text
          and a.after ->> 'control' = 'human' and a.after ->> 'reason' = any(${WITH_YOU_REASONS})
          and a.created_at >= ${start} and a.created_at < ${end})
        or (c.control = 'human' and c.control_reason = any(${WITH_YOU_REASONS})
          and c.control_changed_at >= ${start} and c.control_changed_at < ${end})
        or exists (select 1 from messages o where o.conversation_id = c.id
          and o.direction = 'outbound' and o.author = 'human' and not o.imported
          and o.created_at >= ${start} and o.created_at < ${end})
        or exists (select 1 from turns t where t.conversation_id = c.id
          and t.state = 'sent' and t.draft_text is not null
          and t.started_at >= ${start} and t.started_at < ${end}))`;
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
