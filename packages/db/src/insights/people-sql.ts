import { MS_PER_MINUTE } from '@app/core';
import type { Tx } from '../index.ts';
import { UNANSWERED_AFTER_HOURS } from '../results/pilot-metrics.ts';
import {
  answer,
  InsightQuery,
  peopleFor,
  row,
  type InsightAnswer,
  type InsightInput,
  type InsightPerson,
} from './catalog.ts';

// JOR-06 (H-133): questions about people waiting. Names come only from contacts and only for a
// member with `customers: read`; message text is never read.

const MINUTES_PER_HOUR = 60;
const WAITING_MS = UNANSWERED_AFTER_HOURS * MINUTES_PER_HOUR * MS_PER_MINUTE;
const NOT_BOOKED = 'not_booked';
const PENDING = 'pending';
const ANSWERED = 'answered';

/** Right now: conversations with a patient message unanswered for more than 2 h (metric 2). */
export async function awaitingReply(tx: Tx, input: InsightInput): Promise<InsightAnswer> {
  const cutoff = new Date(input.now.getTime() - WAITING_MS);
  const people = await tx.$queryRaw<InsightPerson[]>`
    select c.contact_id as "contactId", coalesce(k.name, k.phone_e164) as name
    from conversations c join contacts k on k.id = c.contact_id
    where c.pending_since < ${cutoff}
      and exists (select 1 from messages m where m.conversation_id = c.id
        and m.direction = 'inbound' and not m.imported and m.created_at >= c.pending_since)
    order by c.pending_since asc`;
  return answer(InsightQuery.awaitingReply, {
    total: people.length,
    people: peopleFor(people, input.withNames),
  });
}

/** Contacts who asked the price in the period and have no booking since that question. */
export async function priceNoBooking(tx: Tx, input: InsightInput): Promise<InsightAnswer> {
  const { start, end } = input.range;
  const asked = await tx.$queryRaw<(InsightPerson & { booked: boolean })[]>`
    with asked as (
      select contact_id, min(created_at) as at from journey_events
      where kind = 'price_asked' and created_at >= ${start} and created_at < ${end}
      group by contact_id)
    select a.contact_id as "contactId", coalesce(k.name, k.phone_e164) as name,
      exists (select 1 from journey_events b where b.contact_id = a.contact_id
        and b.kind = 'booked' and b.created_at >= a.at) as booked
    from asked a join contacts k on k.id = a.contact_id
    order by a.at desc`;
  const waiting = asked.filter((one) => !one.booked);
  return answer(InsightQuery.priceNoBooking, {
    total: waiting.length,
    rows: [row({ key: NOT_BOOKED, count: waiting.length, of: asked.length })],
    people: peopleFor(
      waiting.map(({ contactId, name }) => ({ contactId, name })),
      input.withNames,
    ),
  });
}

/** Questions the assistant could not answer in the period, and how many are still open. */
export async function unansweredQuestions(tx: Tx, input: InsightInput): Promise<InsightAnswer> {
  const { start, end } = input.range;
  const [counts] = await tx.$queryRaw<{ total: number; pending: number }[]>`
    select count(*)::int as total,
      count(*) filter (where answer is null and not active)::int as pending
    from knowledge_items
    where source = 'unanswered' and created_at >= ${start} and created_at < ${end}`;
  const total = counts?.total ?? 0;
  const pending = counts?.pending ?? 0;
  return answer(InsightQuery.unansweredQuestions, {
    total,
    rows: [
      row({ key: PENDING, count: pending, of: total }),
      row({ key: ANSWERED, count: total - pending, of: total }),
    ],
  });
}
