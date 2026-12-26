import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { documentDigits } from '@/lib/document-mask';
import { ONBOARDING_KEY } from '../onboarding/onboarding-api';

// Mirrors apps/api/src/billing/billing-routes.ts; the web does not import server code.

export interface BillingPlan {
  id: string;
  franchise: number;
  overageCents: number;
  monthlyCents: number;
}

export interface Billing {
  /** false: the server has no Asaas key; nothing can be charged. */
  enabled: boolean;
  plan: string;
  /** setup: no first payment yet (the assistant waits); trial: the free days (H-266). */
  status: 'setup' | 'trial' | 'active' | 'restricted' | 'cancelled';
  subscribed: boolean;
  /** Courtesy account: active with nothing to charge; no plan choice, no cancel. */
  complimentary: boolean;
  /** H-183: ISO end of the courtesy plan, or null. */
  planEndsAt: string | null;
  /** H-266: "Ligar o assistente" starts the free days, with nothing to pay. */
  trialAvailable: boolean;
  trialDays: number;
  /** Conversations the free days include. */
  trialConversations: number;
  /** ISO end of the free days, once started. */
  trialEndsAt: string | null;
  documentSet: boolean;
  /** ISO date of the oldest unpaid invoice, or null. */
  overdueSince: string | null;
  invoiceUrl: string | null;
  /** Cancelled subscription: ISO moment the assistant stops (end of the paid period), or null. */
  endsAt: string | null;
  plans: BillingPlan[];
  /** One-time setup fee, charged when the client chooses a plan while `setupFeeDue`. */
  setupFeeCents: number;
  /** The fee is paid in this many interest-free installments, a month apart. */
  setupFeeInstallments: number;
  setupFeeInstallmentCents: number;
  /** Fee refunded if the assistant is not answering within these business days of paying it. */
  setupGuaranteeBusinessDays: number;
  setupFeeDue: boolean;
  /** H-114: false until the fee's first installment is paid; the AI helpers stay locked. */
  aiAllowed: boolean;
  /** Plan chosen and fee charged; the first month waits for "Ligar o assistente". */
  awaitingActivation: boolean;
  /** The fee's first installment is charged and not paid yet. */
  setupFeeOpen: boolean;
  /** Assistant turned on, first month not paid yet: it waits for that payment. */
  firstMonthOpen: boolean;
  /** What turning the assistant on charges for the first month, referral discount included. */
  firstMonthCents: number;
  /** H-74: the referral discount on the first month, or 0. */
  referralPercent: number;
}

const BILLING_PATH = '/api/billing';
const SUBSCRIPTION_PATH = '/api/billing/subscription';
const PLAN_PATH = '/api/billing/plan';
const DOCUMENT_PATH = '/api/billing/document';
const ACTIVATION_PATH = '/api/billing/activation';
const Method = { post: 'POST', put: 'PUT', delete: 'DELETE' } as const;

export const useBilling = () =>
  useQuery({ queryKey: [BILLING_PATH], queryFn: () => api<Billing>(BILLING_PATH) });

function useBillingMutation<T>(call: (input: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: call,
    onSuccess: () => client.invalidateQueries({ queryKey: [BILLING_PATH] }),
  });
}

export const useSubscribe = () =>
  useBillingMutation((plan: string) =>
    api(SUBSCRIPTION_PATH, { method: Method.post, body: { plan } }),
  );
export const useChangePlan = () =>
  useBillingMutation((plan: string) => api(PLAN_PATH, { method: Method.put, body: { plan } }));
export const useCancel = () =>
  useBillingMutation(() => api(SUBSCRIPTION_PATH, { method: Method.delete }));
export const useSaveDocument = () =>
  useBillingMutation((document: string) =>
    api(DOCUMENT_PATH, { method: Method.put, body: { document: documentDigits(document) } }),
  );

/** "Ligar o assistente": charges the first month and marks the activation step (both queries). */
export function useActivate() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api(ACTIVATION_PATH, { method: Method.post }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: [BILLING_PATH] });
      await client.invalidateQueries({ queryKey: ONBOARDING_KEY });
    },
  });
}
