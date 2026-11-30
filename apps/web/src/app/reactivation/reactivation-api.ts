import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Mirrors apps/api/src/reactivation/reactivation-routes.ts (H-57, spec 10 "Reativar clientes").

export const ReactivationPath = {
  view: '/api/reactivation',
  settings: '/api/reactivation/settings',
  send: '/api/reactivation/send',
} as const;
const POST = 'POST';
const PUT = 'PUT';
/** Prices are milli-cents (cents x 1000), like packages/core/src/meta/pricing.ts. */
const MILLI_CENTS_PER_CENT = 1000;

export interface ReactivationCandidate {
  id: string;
  name: string | null;
  phone: string | null;
  lastVisitAt: string;
}

export interface ReactivationView {
  inactiveDays: number;
  defaultDays: number;
  unitMilliCents: number;
  limit: number;
  candidates: ReactivationCandidate[];
}

/** One count per outcome of the send (same keys as the API). */
export interface ReactivationResult {
  sent: number;
  not_eligible: number;
  no_conversation: number;
  human_control: number;
  channel_blocked: number;
  failed: number;
}

/** Estimated Meta cost of `count` marketing messages, whole cents rounded up. */
export const estimateCents = (count: number, unitMilliCents: number) =>
  Math.ceil((count * unitMilliCents) / MILLI_CENTS_PER_CENT);

export const useReactivation = () =>
  useQuery({
    queryKey: [ReactivationPath.view],
    queryFn: () => api<ReactivationView>(ReactivationPath.view),
  });

export function useSaveReactivationDays() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (inactiveDays: number) =>
      api<ReactivationView>(ReactivationPath.settings, { method: PUT, body: { inactiveDays } }),
    onSuccess: (data) => client.setQueryData([ReactivationPath.view], data),
  });
}

export function useSendReactivation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (contactIds: string[]) =>
      api<ReactivationResult>(ReactivationPath.send, { method: POST, body: { contactIds } }),
    onSettled: () => client.invalidateQueries({ queryKey: [ReactivationPath.view] }),
  });
}
