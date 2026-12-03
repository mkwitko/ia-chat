import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { FailureKind } from '../inbox/learn-api';

// Mirrors GET /api/results/quality (apps/api/src/results/quality-routes.ts).

export interface QualityWeek {
  /** First day of the week, YYYY-MM-DD. */
  weekStart: string;
  conversations: number;
  handedOff: number;
  unanswered: number;
  validationBlocks: number;
  firstResponse: { sample: number; medianSeconds: number | null };
  suggestions: { id: string; question: string; count: number }[];
}

/** H-79: the judge's weekly grades; null while the review is off for this business. */
export interface QualityReview {
  weeks: { weekStart: string; reviewed: number; passed: number }[];
  topFailures: { kind: FailureKind; count: number }[];
  worst: { conversationId: string; name: string | null; failures: FailureKind[] }[];
}

export interface QualityView {
  week: QualityWeek | null;
  minSample: number;
  review: QualityReview | null;
}

export const useQuality = () =>
  useQuery({
    queryKey: ['results', 'quality'],
    queryFn: () => api<QualityView>('/api/results/quality'),
  });
