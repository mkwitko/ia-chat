import { MS_PER_DAY } from '@app/core';
import type { Tx } from '../index.ts';
import { answer, InsightQuery, row, type InsightAnswer, type InsightInput } from './catalog.ts';

// JOR-06 (H-133): the journey (JOR-02 events and stage snapshots) as counts. Ids and enums only.

/** The funnel: who wrote in the period, then how many of them reached each step in it. */
const FUNNEL = ['slots_offered', 'booked', 'attended'] as const;
const WROTE = 'wrote';
/** A conversation still before "booked" and untouched this long has stopped there. */
const STOPPED_AFTER_DAYS = 1;

interface Counted {
  key: string;
  count: number;
}

/** Contacts who wrote in the period and, of them, those with each funnel event in it. */
export async function conversionByStage(tx: Tx, input: InsightInput): Promise<InsightAnswer> {
  const { start, end } = input.range;
  const counts = await tx.$queryRaw<Counted[]>`
    with wrote as (
      select distinct contact_id from journey_events
      where kind in ('patient_message', 'price_asked') and created_at >= ${start} and created_at < ${end})
    select e.kind::text as key, count(distinct e.contact_id)::int as count
    from journey_events e join wrote w on w.contact_id = e.contact_id
    where e.created_at >= ${start} and e.created_at < ${end}
    group by e.kind
    union all select ${WROTE}, count(*)::int from wrote`;
  const countOf = (key: string) => counts.find((one) => one.key === key)?.count ?? 0;
  const base = countOf(WROTE);
  return answer(InsightQuery.conversionByStage, {
    total: base,
    rows: [
      row({ key: WROTE, count: base }),
      ...FUNNEL.map((key) => row({ key, count: countOf(key), of: base })),
    ],
  });
}

/** Conversations that stopped before booking, by the stage they stopped at (last move in the period). */
export async function abandonmentByStage(tx: Tx, input: InsightInput): Promise<InsightAnswer> {
  const { start, end } = input.range;
  const stoppedBefore = new Date(input.now.getTime() - STOPPED_AFTER_DAYS * MS_PER_DAY);
  const counts = await tx.$queryRaw<Counted[]>`
    select journey_stage::text as key, count(*)::int as count from conversations
    where journey_stage in ('new_contact', 'interest', 'service_clarified', 'slots_offered', 'booking_started')
      and journey_stage_at >= ${start} and journey_stage_at < ${end}
      and journey_stage_at < ${stoppedBefore}
    group by journey_stage order by count desc, key`;
  const total = counts.reduce((sum, one) => sum + one.count, 0);
  return answer(InsightQuery.abandonmentByStage, {
    total,
    rows: counts.map(({ key, count }) => row({ key, count, of: total })),
  });
}

/** Per service: contacts with a journey event about it in the period, and how many booked it. */
export async function leadsByService(tx: Tx, input: InsightInput): Promise<InsightAnswer> {
  const { start, end } = input.range;
  const counts = await tx.$queryRaw<
    { key: string; label: string; leads: number; booked: number }[]
  >`
    select s.id::text as key, s.name as label, count(distinct e.contact_id)::int as leads,
      count(distinct e.contact_id) filter (where e.kind = 'booked')::int as booked
    from journey_events e join services s on s.id = e.service_id
    where e.created_at >= ${start} and e.created_at < ${end}
    group by s.id, s.name order by leads desc, label`;
  // A contact interested in two services is one lead in the total.
  const [people] = await tx.$queryRaw<{ n: number }[]>`
    select count(distinct contact_id)::int as n from journey_events
    where service_id is not null and created_at >= ${start} and created_at < ${end}`;
  return answer(InsightQuery.leadsByService, {
    total: people?.n ?? 0,
    rows: counts.map(({ key, label, leads, booked }) =>
      row({ key, label, count: booked, of: leads }),
    ),
  });
}
