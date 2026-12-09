import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { FeatureState } from '../features/features-api';

// Mirrors apps/api/src/growth/recovery-routes.ts (JOR-05, H-130).

const PATH = '/api/growth/recovery';
const PUT = 'PUT';
/** The API refuses a text with a time or a price. */
export const TIME_OR_PRICE = 'time_or_price_in_text';

export type RecoveryReason =
  | 'asked_price'
  | 'slots_not_chosen'
  | 'booking_unfinished'
  | 'cancelled'
  | 'no_show'
  | 'package_finished';

export interface RecoveryItem {
  reason: RecoveryReason;
  /** Null until the owner approves one: nothing goes out for this reason. */
  text: string | null;
  defaultText: string;
}

export interface RecoveryView {
  feature: FeatureState;
  reasons: RecoveryItem[];
}

export const useRecovery = () =>
  useQuery({ queryKey: [PATH], queryFn: () => api<RecoveryView>(PATH) });

export function useSaveRecovery() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { reason: RecoveryReason; text: string | null }) =>
      api<RecoveryView>(PATH, { method: PUT, body }),
    onSuccess: (data) => client.setQueryData([PATH], data),
  });
}
