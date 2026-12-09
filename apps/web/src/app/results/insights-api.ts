import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Period } from './results-api';

// Mirrors /api/insights and /api/results/journey (JOR-06, H-133); the web does not import server
// code. Every number is the API's; a share comes as null under the minimum sample.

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

export interface InsightRow {
  group: string;
  key: string;
  label: string | null;
  count: number;
  of: number | null;
  percent: number | null;
}

export interface InsightAnswer {
  queryId: InsightQuery;
  total: number;
  rows: InsightRow[];
  /** Null when this member may not see names (H-133) or the question lists none. */
  people: { contactId: string; name: string | null }[] | null;
  minSample: number;
}

export interface Answered {
  period: Period;
  answer: InsightAnswer;
}

export type AskResult = ({ understood: true } & Answered) | { understood: false };

const INSIGHTS_KEY = 'insights';
const POST = 'POST';

export const useInsight = (pick: { queryId: InsightQuery; period: Period } | null) =>
  useQuery({
    queryKey: [INSIGHTS_KEY, pick?.queryId, pick?.period],
    queryFn: () =>
      api<Answered>(
        `/api/insights/${pick?.queryId ?? ''}?period=${encodeURIComponent(pick?.period ?? '')}`,
      ),
    enabled: pick !== null,
  });

export const useAskInsight = () =>
  useMutation({
    mutationFn: (text: string) =>
      api<AskResult>('/api/insights/ask', { method: POST, body: { text } }),
  });

export const useJourney = (period: Period) =>
  useQuery({
    queryKey: [INSIGHTS_KEY, 'journey', period],
    queryFn: () =>
      api<{ period: Period; answers: InsightAnswer[] }>(`/api/results/journey?period=${period}`),
    placeholderData: keepPreviousData,
  });
