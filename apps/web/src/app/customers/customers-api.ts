import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Path as AgendaPath } from '../agenda/agenda-api';
import type {
  ConsentKind,
  CustomerDetail,
  CustomerPreferences,
  CustomerSummary,
  LostReason,
  Origin,
  Outcome,
  Stage,
} from './customers-types';

export const HOME_KEY = ['home'];
export const CUSTOMERS_KEY = ['customers'];
export const CUSTOMER_KEY = ['customer'];

const BASE = '/api/customers';
const Method = { post: 'POST', patch: 'PATCH', put: 'PUT', delete: 'DELETE' } as const;

export function useCustomers({ q, stage, tag }: CustomerFilter) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (stage) params.set('stage', stage);
  if (tag) params.set('tag', tag);
  return useQuery({
    queryKey: [...CUSTOMERS_KEY, q, stage, tag],
    placeholderData: keepPreviousData,
    queryFn: () => api<CustomerSummary[]>(`${BASE}?${params}`),
  });
}

export interface CustomerFilter {
  q: string;
  stage: Stage | null;
  /** H-58: only with the CRM feature on. */
  tag: string | null;
}

export const useCustomer = (id: string) =>
  useQuery({
    queryKey: [...CUSTOMER_KEY, id],
    queryFn: () => api<CustomerDetail>(`${BASE}/${id}`),
  });

/** Every screen that shows customers, the home counts and the agenda reload after a write. */
export function useRefreshCustomers() {
  const client = useQueryClient();
  return () =>
    Promise.all(
      [HOME_KEY, CUSTOMERS_KEY, CUSTOMER_KEY, [AgendaPath.agenda]].map((queryKey) =>
        client.invalidateQueries({ queryKey }),
      ),
    );
}

function useWrite<T>(call: (input: T) => Promise<unknown>) {
  const refresh = useRefreshCustomers();
  return useMutation({ mutationFn: call, onSuccess: refresh });
}

export interface CustomerPatch {
  name?: string;
  origin?: Origin;
  originRef?: string | null;
  /** Empty string clears it. */
  email?: string;
}

export const useUpdateCustomer = (id: string) =>
  useWrite((body: CustomerPatch) => api(`${BASE}/${id}`, { method: Method.patch, body }));

/** H-80: replaces the three preferences at once. */
export const useSavePreferences = (id: string) =>
  useWrite((body: CustomerPreferences) =>
    api(`${BASE}/${id}/preferences`, { method: Method.put, body }),
  );

export interface StageChange {
  stage: Stage | null;
  lostReason?: LostReason;
}

export const useSetStage = (id: string) =>
  useWrite((body: StageChange) => api(`${BASE}/${id}/stage`, { method: Method.post, body }));

/** RF-60: the whole record as text; the browser saves it as a file. */
export const useExportCustomer = (id: string) =>
  useMutation({ mutationFn: () => api<{ text: string }>(`${BASE}/${id}/export`) });

/** RF-61: for good. */
export const useEraseCustomer = (id: string) =>
  useWrite(() => api(`${BASE}/${id}`, { method: Method.delete }));

export const useRecordConsent = (id: string) =>
  useWrite((kind: ConsentKind) =>
    api(`${BASE}/${id}/consent`, { method: Method.post, body: { kind } }),
  );

export interface AttendanceInput {
  id: string;
  outcome: Outcome;
}

export const useAttendance = () =>
  useWrite(({ id, outcome }: AttendanceInput) =>
    api(`${AgendaPath.appointments}/${id}/attendance`, { method: Method.post, body: { outcome } }),
  );

export const CUSTOMER_TAGS_KEY = ['customer-tags'];

/** H-58: every tag in use, for the filter. Only asked for while the CRM feature is on. */
export const useCustomerTags = (enabled: boolean) =>
  useQuery({
    queryKey: CUSTOMER_TAGS_KEY,
    enabled,
    queryFn: () => api<string[]>(`${BASE}/tags`),
  });

export interface CrmPatch {
  tags?: string[];
  notes?: string | null;
}

export function useSaveCrm(id: string) {
  const refresh = useRefreshCustomers();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CrmPatch) => api(`${BASE}/${id}/crm`, { method: Method.patch, body }),
    onSuccess: async () => {
      await refresh();
      await client.invalidateQueries({ queryKey: CUSTOMER_TAGS_KEY });
    },
  });
}
