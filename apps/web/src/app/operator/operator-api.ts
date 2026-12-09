import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Step } from '../onboarding/onboarding-api';

// Mirrors apps/api/src/operator/*; the web does not import server code.

export interface ClientRow {
  id: string;
  name: string;
  plan: string;
  status: string;
  setupFee: string;
  channelConnected: boolean;
  conversations: number;
  franchise: number;
  revenueCents: number;
  costCents: number;
  marginCents: number;
  failedTurns: number;
  discardedTurns: number;
  handoffs: number;
  /** H-79: weekly review of answers by the judge (costs Neurons; off by default). */
  qualityReview: boolean;
}

export interface Funnel {
  signups: number;
  steps: { step: Step; count: number }[];
}

/** Mirrors apps/api/src/operator/meta-overview.ts (H-05). */
export interface MetaOverview {
  month: string;
  tenants: number;
  totals: {
    serviceUsed: number;
    serviceOver: number;
    utilityBillable: number;
    marketingBillable: number;
    estimatedCostCents: number;
  };
  top: { id: string; name: string; serviceUsed: number; estimatedCostCents: number }[];
}

/** H-113: the judge's weekly grades, an internal record (never shown to the professional). */
export interface ReviewRecord {
  weeks: { weekStart: string; reviewed: number; passed: number }[];
  failed: { conversationId: string; failures: string[] }[];
}

export interface TenantConversations {
  review: ReviewRecord;
  costs: { conversationId: string; costCents: number }[];
  issues: { conversationId: string; state: string; turns: number }[];
  handoffs: { conversationId: string; reason: string | null }[];
}

export interface Problem {
  id: string;
  event: string;
  tenantId: string | null;
  queue: string | null;
  jobId: string | null;
  conversationId: string | null;
  turnId: string | null;
  code: string | null;
  createdAt: string;
}

export interface OwnerGrant {
  operatorEmail: string | null;
  reason: string;
  grantedAt: string;
  expiresAt: string;
}

const ME_PATH = '/api/operator/me';
const CLIENTS_PATH = '/api/operator/clients';
const FUNNEL_PATH = '/api/operator/funnel';
const META_PATH = '/api/operator/meta-usage';
const PROBLEMS_PATH = '/api/operator/problems';
const OWNER_PATH = '/api/operator-access';
const POST = 'POST';
const tenantPath = (tenantId: string, leaf: string) => `/api/operator/tenants/${tenantId}/${leaf}`;

/** True only for platform operators; everyone else gets `operator: false` and never sees the area. */
export const useIsOperator = () =>
  useQuery({
    queryKey: [ME_PATH],
    queryFn: () => api<{ operator: boolean }>(ME_PATH),
    retry: false,
  }).data?.operator === true;

export const useClients = () =>
  useQuery({
    queryKey: [CLIENTS_PATH],
    queryFn: () => api<ClientRow[]>(CLIENTS_PATH),
    retry: false,
  });

export const useFunnel = () =>
  useQuery({ queryKey: [FUNNEL_PATH], queryFn: () => api<Funnel>(FUNNEL_PATH), retry: false });

export const useMetaOverview = () =>
  useQuery({
    queryKey: [META_PATH],
    queryFn: () => api<MetaOverview>(META_PATH),
    retry: false,
  });

export const useProblems = () =>
  useQuery({
    queryKey: [PROBLEMS_PATH],
    queryFn: () => api<Problem[]>(PROBLEMS_PATH),
    retry: false,
  });

export const useOwnerGrants = () =>
  useQuery({ queryKey: [OWNER_PATH], queryFn: () => api<OwnerGrant[]>(OWNER_PATH), retry: false });

export interface GrantRequest {
  tenantId: string;
  reason: string;
  hours: number;
}

export const useRequestAccess = () =>
  useMutation({
    mutationFn: ({ tenantId, ...body }: GrantRequest) =>
      api(tenantPath(tenantId, 'access'), { method: POST, body }),
  });

export const useTenantConversations = (tenantId: string, enabled: boolean) =>
  useQuery({
    queryKey: [CLIENTS_PATH, tenantId, 'conversations'],
    queryFn: () => api<TenantConversations>(tenantPath(tenantId, 'conversations')),
    enabled,
    retry: false,
  });

/** H-79: turns the weekly quality review of one client on or off, then refreshes the table. */
export function useSetQualityReview() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ tenantId, enabled }: { tenantId: string; enabled: boolean }) =>
      api(tenantPath(tenantId, 'quality-review'), { method: 'PUT', body: { enabled } }),
    onSuccess: () => client.invalidateQueries({ queryKey: [CLIENTS_PATH] }),
  });
}

export interface CourtesyRequest {
  tenantId: string;
  plan: string;
  setupFee: string;
}

/** Owner, 09/12/2026: opens an account by hand (waiver or paid outside), then refreshes the table. */
export function useGrantCourtesy() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ tenantId, ...body }: CourtesyRequest) =>
      api(tenantPath(tenantId, 'courtesy'), { method: 'PUT', body }),
    onSuccess: () => client.invalidateQueries({ queryKey: [CLIENTS_PATH] }),
  });
}
