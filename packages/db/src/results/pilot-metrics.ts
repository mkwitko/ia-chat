import { MS_PER_DAY, MS_PER_MINUTE } from '@app/core';
import { touchedByYou, type TimeRange } from '../conversation-stats.ts';
import { loadFacts, stageOf } from '../customers/facts.ts';
import { PipelineStage } from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';

// Spec 11 metrics 2, 4, 7, 11 and 15 (H-62). Row security limits every query to the tenant.
// Imported history (E-24b) never counts: every message filter carries `not imported`.

/** Metric 2: N of "conversas sem resposta". Fixed at the spec's default until the owner asks for a setting. */
export const UNANSWERED_AFTER_HOURS = 2;
const MINUTES_PER_HOUR = 60;
const MS_PER_HOUR = MINUTES_PER_HOUR * MS_PER_MINUTE;
const NO_COST = 0n;
const HALF = 2;

interface One {
  n: number;
}

export interface Ratio {
  part: number;
  total: number;
}

/** Metric 2: conversations waiting for an answer for more than N hours right now (a real patient message since `pending_since`). */
export async function waitingConversations(tx: Tx, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - UNANSWERED_AFTER_HOURS * MS_PER_HOUR);
  const [row] = await tx.$queryRaw<One[]>`
    select count(*)::int as n from conversations c
    where c.pending_since < ${cutoff}
      and exists (select 1 from messages m where m.conversation_id = c.id
        and m.direction = 'inbound' and not m.imported and m.created_at >= c.pending_since)`;
  return row?.n ?? 0;
}

/** Metric 4: of the conversations the assistant answered in the period, those the professional never had a hand in. */
export async function resolvedByAssistant(tx: Tx, range: TimeRange): Promise<Ratio> {
  const { start, end } = range;
  const [row] = await tx.$queryRaw<Ratio[]>`
    select count(*)::int as total, count(*) filter (where not ${touchedByYou(range)})::int as part
    from conversations c
    where exists (select 1 from messages m where m.conversation_id = c.id
      and m.direction = 'outbound' and m.author = 'ai' and not m.imported
      and m.created_at >= ${start} and m.created_at < ${end})`;
  return row ?? { part: 0, total: 0 };
}

/** Metric 7: new contacts of the period (metric 3's people) with at least one booking not cancelled. */
export async function leadConversion(tx: Tx, { start, end }: TimeRange): Promise<Ratio> {
  const [row] = await tx.$queryRaw<Ratio[]>`
    select count(*)::int as total,
      count(*) filter (where exists (select 1 from appointments a
        where a.contact_id = c.id and a.status <> 'cancelled'))::int as part
    from contacts c
    where c.created_at >= ${start} and c.created_at < ${end}
      and exists (select 1 from messages m join conversations v on v.id = m.conversation_id
        where v.contact_id = c.id and m.direction = 'inbound' and not m.imported)`;
  return row ?? { part: 0, total: 0 };
}

/** Metric 15 numerator: AI cost of the period in micro-dollars (the API converts at H-09's rate). */
export async function aiCostMicroUsd(tx: Tx, { start, end }: TimeRange): Promise<bigint> {
  const { _sum } = await tx.aiUsage.aggregate({
    where: { createdAt: { gte: start, lt: end } },
    _sum: { costMicroUsd: true },
  });
  return _sum.costMicroUsd ?? NO_COST;
}

export interface StageRow {
  stage: PipelineStage;
  count: number;
  /** Median whole days since entering the stage; null when no entry of it was logged. */
  medianDays: number | null;
}

/** Metric 11: every contact by its current stage (the same derivation as Clientes) and the time in it. */
export async function leadsByStage(tx: Tx, now: Date): Promise<StageRow[]> {
  const [facts, entries] = await Promise.all([
    loadFacts(tx),
    tx.$queryRaw<{ contactId: string; stage: PipelineStage; at: Date }[]>`
      select distinct on (contact_id) contact_id as "contactId", to_stage as stage, created_at as at
      from contact_stage_events order by contact_id, created_at desc, id desc`,
  ]);
  const entered = new Map(entries.map((row) => [row.contactId, row]));
  const days = new Map<PipelineStage, number[]>(Object.values(PipelineStage).map((s) => [s, []]));
  const counts = new Map<PipelineStage, number>();
  for (const row of facts) {
    const stage = stageOf(row, now);
    counts.set(stage, (counts.get(stage) ?? 0) + 1);
    const entry = entered.get(row.contactId);
    if (entry?.stage === stage)
      days.get(stage)?.push(Math.floor((now.getTime() - entry.at.getTime()) / MS_PER_DAY));
  }
  return Object.values(PipelineStage).map((stage) => ({
    stage,
    count: counts.get(stage) ?? 0,
    medianDays: median(days.get(stage) ?? []),
  }));
}

/** The lower middle value: whole days stay whole. */
function median(values: number[]): number | null {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / HALF)] ?? null;
}
