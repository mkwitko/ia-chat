import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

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

export interface QualityView {
  week: QualityWeek | null;
  minSample: number;
}

export const useQuality = () =>
  useQuery({
    queryKey: ['results', 'quality'],
    queryFn: () => api<QualityView>('/api/results/quality'),
  });
