import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { FeatureKey, useFeatureOn } from '../features/features-api';

// Mirrors apps/api/src/deposits/*-routes.ts (H-52, spec 05 "Sinal via Pix").

export const DepositPath = {
  list: '/api/deposits',
  settings: '/api/deposits/settings',
  confirm: (id: string) => `/api/deposits/${id}/confirm`,
} as const;
const POST = 'POST';
const PUT = 'PUT';

export interface PendingDeposit {
  id: string;
  amountCents: number;
  /** Null: optional prepayment, the slot is not held (H-85). */
  expiresAt: string | null;
  startsAt: string;
  serviceName: string;
  contactId: string;
  contactName: string | null;
  /** H-53: the client sent what looks like this receipt; the professional still checks. */
  receipt: boolean;
}

// Mirrors the Prisma enums of H-85 (packages/db/prisma/schema/features.prisma).
export const PrepaymentMode = { none: 'none', deposit: 'deposit', full: 'full' } as const;
export type PrepaymentMode = (typeof PrepaymentMode)[keyof typeof PrepaymentMode];
export const AmountKind = { fixed: 'fixed', percent: 'percent' } as const;
export type AmountKind = (typeof AmountKind)[keyof typeof AmountKind];
export const DepositMethod = { pix: 'pix', card: 'card' } as const;
export type DepositMethod = (typeof DepositMethod)[keyof typeof DepositMethod];

export interface DepositSettings {
  mode: PrepaymentMode;
  amountKind: AmountKind;
  fixedCents: number | null;
  percent: number | null;
  required: boolean;
  methods: DepositMethod[];
  pixKey: string;
  receiverName: string;
  city: string;
  holdMinutes: number;
  refundPolicy: string | null;
}

export interface DepositService {
  id: string;
  name: string;
  priceCents: number;
  depositCents: number | null;
  depositPercent: number | null;
}

export interface DepositSettingsView {
  settings: DepositSettings | null;
  services: DepositService[];
  feature: { included: boolean; enabled: boolean } | undefined;
  /** What the connected provider accepts; card shows "em breve" until it is here. */
  availableMethods: DepositMethod[];
}

export type DepositSettingsInput = DepositSettings & {
  services: { id: string; depositCents: number | null; depositPercent: number | null }[];
};

export const usePendingDeposits = (enabled = true) =>
  useQuery({
    queryKey: [DepositPath.list],
    queryFn: () => api<PendingDeposit[]>(DepositPath.list),
    enabled,
  });

/** How many deposits wait for the professional's tap; 0 while the feature is off (no request). */
export function usePendingDepositCount(): number {
  const on = useFeatureOn(FeatureKey.pixDeposit);
  return usePendingDeposits(on).data?.length ?? 0;
}

export function useConfirmDeposit() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<{ status: string }>(DepositPath.confirm(id), { method: POST }),
    onSettled: () => client.invalidateQueries({ queryKey: [DepositPath.list] }),
  });
}

export const useDepositSettings = () =>
  useQuery({
    queryKey: [DepositPath.settings],
    queryFn: () => api<DepositSettingsView>(DepositPath.settings),
  });

export function useSaveDepositSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: DepositSettingsInput) =>
      api<DepositSettingsView>(DepositPath.settings, { method: PUT, body }),
    onSuccess: (data) => client.setQueryData([DepositPath.settings], data),
  });
}
