import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Mirrors apps/api/src/payments/*; the web does not import server code.

export const AccountStatus = {
  awaitingDocuments: 'awaiting_documents',
  inReview: 'in_review',
  approved: 'approved',
  rejected: 'rejected',
} as const;
export type AccountStatus = (typeof AccountStatus)[keyof typeof AccountStatus];

export const ChargeStatus = {
  pending: 'pending',
  paid: 'paid',
  overdue: 'overdue',
  cancelled: 'cancelled',
} as const;
export type ChargeStatus = (typeof ChargeStatus)[keyof typeof ChargeStatus];

export interface PaymentsView {
  /** False: this server has no Asaas key; the screen says it is unavailable. */
  enabled: boolean;
  status: AccountStatus | null;
}

export interface ChargeItem {
  id: string;
  contactId: string;
  contactName: string | null;
  appointmentId: string | null;
  amountCents: number;
  description: string;
  dueDate: string;
  status: ChargeStatus;
  invoiceUrl: string;
  paidAt: string | null;
}

export interface AccountInput {
  name: string;
  email: string;
  document: string;
  birthDate?: string | undefined;
  companyType?: string | undefined;
  incomeCents: number;
  mobilePhone: string;
  address: string;
  addressNumber: string;
  province: string;
  postalCode: string;
}

export interface ChargeInput {
  contactId: string;
  appointmentId?: string | undefined;
  amountCents: number;
  description: string;
  dueDate: string;
  patientDocument: string;
}

const BASE = '/api/payments';
const Path = {
  account: `${BASE}/account`,
  onboarding: `${BASE}/onboarding`,
  charges: `${BASE}/charges`,
} as const;
const Method = { post: 'POST', delete: 'DELETE' } as const;

export const usePayments = () =>
  useQuery({ queryKey: [BASE], queryFn: () => api<PaymentsView>(BASE) });

export const useCharges = (contactId?: string) =>
  useQuery({
    queryKey: [Path.charges, contactId ?? null],
    queryFn: () =>
      api<{ charges: ChargeItem[] }>(
        contactId ? `${Path.charges}?contactId=${contactId}` : Path.charges,
      ),
  });

export function useOpenAccount() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: AccountInput) => api(Path.account, { method: Method.post, body }),
    onSuccess: () => client.invalidateQueries({ queryKey: [BASE] }),
  });
}

export const useOnboardingUrl = () =>
  useMutation({ mutationFn: () => api<{ url: string | null }>(Path.onboarding) });

export function useCreateCharge() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ChargeInput) => api<ChargeItem>(Path.charges, { method: Method.post, body }),
    onSuccess: () => client.invalidateQueries({ queryKey: [Path.charges] }),
  });
}

export function useCancelCharge() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`${Path.charges}/${id}`, { method: Method.delete }),
    onSuccess: () => client.invalidateQueries({ queryKey: [Path.charges] }),
  });
}
