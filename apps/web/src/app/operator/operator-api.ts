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
  /** H-209 operational numbers; mirrors apps/api/src/operator/client-ops.ts. */
  channelStatus: string | null;
  lastInboundAt: string | null;
  lastActivityAt: string | null;
  conversations7d: number;
  conversationsTotal: number;
  humanTotal: number;
  humanOwnerEcho: number;
  humanHandoff: number;
  handoffs7d: number;
  failedTurns24h: number;
  diagnosisFindings: number;
  calendarConnected: boolean;
  paymentAccount: string | null;
  setupIssues: number;
  conversations: number;
  franchise: number;
  revenueCents: number;
  costCents: number;
  marginCents: number;
  failedTurns: number;
  discardedTurns: number;
  handoffs: number;
  /** H-79: daily review of answers by the judge (costs Neurons; off by default). */
  qualityReview: boolean;
  /** H-168: account e-mails, owner first. Operator-only account data; never logged. */
  ownerEmail: string | null;
  members: { email: string; role: string }[];
  /** H-169: when the courtesy plan stops holding (ISO), or null. */
  planEndsAt: string | null;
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

/** H-113: the judge's daily grades, an internal record (never shown to the professional). */
export interface ReviewRecord {
  days: { reviewDay: string; reviewed: number; passed: number }[];
  failed: { conversationId: string; failures: string[] }[];
}

/** H-299: the daily score of every conversation, 0 to 10 (operator area only). */
export interface ScoreRecord {
  days: { day: string; conversations: number; average: number }[];
  worst: { conversationId: string; day: string; score: number; problems: ConversationProblem[] }[];
}
export type ConversationProblem = 'ignored' | 'repeated' | 'misunderstood' | 'upset';

export interface TenantConversations {
  review: ReviewRecord;
  scores: ScoreRecord;
  costs: { conversationId: string; costCents: number }[];
  issues: { conversationId: string; state: string; turns: number }[];
  handoffs: { conversationId: string; reason: string | null }[];
}

const ME_PATH = '/api/operator/me';
export const CLIENTS_PATH = '/api/operator/clients';
const FUNNEL_PATH = '/api/operator/funnel';
const META_PATH = '/api/operator/meta-usage';
export const tenantPath = (tenantId: string, leaf: string) =>
  `/api/operator/tenants/${tenantId}/${leaf}`;

/** True only for platform operators; everyone else gets `operator: false` and never sees the area. */
export const useOperatorProbe = () =>
  useQuery({
    queryKey: [ME_PATH],
    queryFn: () => api<{ operator: boolean }>(ME_PATH),
    retry: false,
  });

export const useIsOperator = () => useOperatorProbe().data?.operator === true;

export const useClients = () =>
  useQuery({
    queryKey: [CLIENTS_PATH],
    queryFn: () => api<ClientRow[]>(CLIENTS_PATH),
    retry: false,
  });

/** Per-conversation debug data of one client (ids and numbers only); loads when a client is chosen. */
export const useTenantConversations = (tenantId: string) =>
  useQuery({
    queryKey: [CLIENTS_PATH, tenantId, 'conversations'],
    queryFn: () => api<TenantConversations>(tenantPath(tenantId, 'conversations')),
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

/** H-79: turns the daily quality review of one client on or off, then refreshes the table. */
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
  /** H-169: how long the plan holds, in months or in free days (exactly one). */
  months?: number;
  days?: number;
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
