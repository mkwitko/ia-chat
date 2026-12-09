import { MIN_SAMPLE } from '../results/recovered.ts';

// JOR-06 (H-133): the closed catalog of questions the professional can ask about the business.
// Every answer is a count from SQL under the tenant's row security; a model only ever picks one
// of these ids and a period, never writes a number. No rate below MIN_SAMPLE cases.

export const InsightQuery = {
  awaitingReply: 'awaiting_reply',
  priceNoBooking: 'price_no_booking',
  emptySlotsNextWeek: 'empty_slots_next_week',
  bookingsBySource: 'bookings_by_source',
  abandonmentByStage: 'abandonment_by_stage',
  unansweredQuestions: 'unanswered_questions',
  occupancyByDayPeriod: 'occupancy_by_day_period',
  leadsByService: 'leads_by_service',
  conversionByStage: 'conversion_by_stage',
} as const;
export type InsightQuery = (typeof InsightQuery)[keyof typeof InsightQuery];

export const INSIGHT_QUERIES: readonly InsightQuery[] = Object.values(InsightQuery);

export const isInsightQuery = (value: string): value is InsightQuery =>
  INSIGHT_QUERIES.some((id) => id === value);

/** Names listed under an answer at most (the count is always the full one). */
export const PEOPLE_SHOWN = 10;

export interface InsightRange {
  start: Date;
  end: Date;
}

export interface InsightInput {
  range: InsightRange;
  now: Date;
  timezone: string;
  /** H-133: names only for a member with `customers: read`. */
  withNames: boolean;
}

/** One line of an answer: `count` of `of` (when there is a base), as a share only from MIN_SAMPLE. */
export interface InsightRow {
  /** What the line splits by (e.g. `creator`, `origin`, a weekday); empty when there is one split. */
  group: string;
  key: string;
  /** A name from the account (a service); never patient data. */
  label: string | null;
  count: number;
  of: number | null;
  percent: number | null;
}

export interface InsightPerson {
  contactId: string;
  name: string | null;
}

export interface InsightAnswer {
  queryId: InsightQuery;
  total: number;
  rows: InsightRow[];
  /** Null when the member may not see names, or the question lists none. */
  people: InsightPerson[] | null;
  minSample: number;
}

const PERCENT = 100;

/** `count` of `of` as a whole percent, or null under the minimum sample. */
export const percentOf = (count: number, of: number): number | null =>
  of >= MIN_SAMPLE && of > 0 ? Math.round((count / of) * PERCENT) : null;

interface RowInput {
  group?: string;
  key: string;
  label?: string | null;
  count: number;
  of?: number | null;
}

export const row = ({ group = '', key, label = null, count, of = null }: RowInput): InsightRow => ({
  group,
  key,
  label,
  count,
  of,
  percent: of === null ? null : percentOf(count, of),
});

export const answer = (
  queryId: InsightQuery,
  parts: { total: number; rows?: InsightRow[]; people?: InsightPerson[] | null },
): InsightAnswer => ({
  queryId,
  total: parts.total,
  rows: parts.rows ?? [],
  people: parts.people ?? null,
  minSample: MIN_SAMPLE,
});

/** The first names of the list, or null for a member without `customers: read`. */
export const peopleFor = (people: InsightPerson[], withNames: boolean): InsightPerson[] | null =>
  withNames ? people.slice(0, PEOPLE_SHOWN) : null;
