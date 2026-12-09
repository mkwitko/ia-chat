import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useRefreshCustomers } from './customers-api';
import type { DayPeriod } from './customers-types';

// Mirrors apps/api/src/customers/facts-routes.ts (JOR-03, H-127).

export const FactKind = {
  preferredPeriod: 'preferred_period',
  preferredWeekdays: 'preferred_weekdays',
  serviceInterest: 'service_interest',
} as const;
export type FactKind = (typeof FactKind)[keyof typeof FactKind];

export const FactSource = { patient: 'patient', professional: 'professional' } as const;

export interface SaidFact {
  kind: FactKind;
  source: string;
  period: DayPeriod | null;
  weekdays: number[];
  serviceName: string | null;
  saidAt: string;
  confirmedAt: string | null;
}

interface FactsView {
  facts: SaidFact[];
}

export const FactAction = { confirm: 'confirm', remove: 'remove' } as const;
export type FactAction = (typeof FactAction)[keyof typeof FactAction];

const path = (customerId: string) => `/api/customers/${customerId}/facts`;
const Method = { post: 'POST', delete: 'DELETE' } as const;

export const useSaidFacts = (customerId: string) =>
  useQuery({ queryKey: [path(customerId)], queryFn: () => api<FactsView>(path(customerId)) });

/** Confirm or remove one fact; the file reloads (a confirmed period or day joins Preferências). */
export function useDecideFact(customerId: string) {
  const client = useQueryClient();
  const refresh = useRefreshCustomers();
  return useMutation({
    mutationFn: ({ kind, action }: { kind: FactKind; action: FactAction }) =>
      action === FactAction.confirm
        ? api<FactsView>(`${path(customerId)}/${kind}/confirm`, { method: Method.post })
        : api<FactsView>(`${path(customerId)}/${kind}`, { method: Method.delete }),
    onSuccess: async (data) => {
      client.setQueryData([path(customerId)], data);
      await refresh();
    },
  });
}
