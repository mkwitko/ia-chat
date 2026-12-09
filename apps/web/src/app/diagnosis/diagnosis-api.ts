import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { DiagnosisItem } from './diagnosis-model';

// GET /api/diagnoses: the professional's own active findings (H-175, H-176).

export const DIAGNOSES_KEY = ['diagnoses'] as const;
const REFRESH_MS = 300_000;

export const useDiagnoses = () =>
  useQuery({
    queryKey: DIAGNOSES_KEY,
    queryFn: () => api<{ items: DiagnosisItem[] }>('/api/diagnoses'),
    refetchInterval: REFRESH_MS,
  });
