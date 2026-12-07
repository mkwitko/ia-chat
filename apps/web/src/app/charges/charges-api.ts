import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { FeatureKey, useFeatureOn } from '../features/features-api';

// Mirrors apps/api/src/charges/*-routes.ts (H-107, spec 05 "Cobrança de sessão e pacote pela chave Pix").

export const ChargePath = {
  list: '/api/charges',
  options: '/api/charges/options',
  forCustomer: (contactId: string) => `/api/customers/${contactId}/charges`,
  act: (id: string, action: ChargeAction) => `/api/charges/${id}/${action}`,
} as const;

export const ChargeAction = {
  confirm: 'confirm',
  undo: 'undo',
  cancel: 'cancel',
  send: 'send',
} as const;
export type ChargeAction = (typeof ChargeAction)[keyof typeof ChargeAction];

export const ChargeKind = { session: 'session', package: 'package' } as const;
export type ChargeKind = (typeof ChargeKind)[keyof typeof ChargeKind];

const POST = 'POST';

export interface PendingCharge {
  id: string;
  kind: ChargeKind;
  description: string;
  amountCents: number;
  contactId: string;
  contactName: string;
}

export interface ChargeOptions {
  services: { id: string; name: string; priceCents: number }[];
  packages: { name: string; priceCents: number; sessions?: number }[];
  keySaved: boolean;
}

export type ChargeRequest =
  | { kind: typeof ChargeKind.session; serviceId: string; appointmentId?: string }
  | { kind: typeof ChargeKind.package; name: string };

export interface MadeCharge {
  id: string;
  text: string;
  code: string;
}

export const usePendingCharges = (enabled = true) =>
  useQuery({
    queryKey: [ChargePath.list],
    queryFn: () => api<PendingCharge[]>(ChargePath.list),
    enabled,
  });

export const useChargeOptions = (enabled: boolean) =>
  useQuery({
    queryKey: [ChargePath.options],
    queryFn: () => api<ChargeOptions>(ChargePath.options),
    enabled,
  });

/** Whether charging by Pix is on (Recursos); false while loading. */
export const useChargesOn = () => useFeatureOn(FeatureKey.sessionPixCharge);

export function useMakeCharge(contactId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ChargeRequest) =>
      api<MadeCharge>(ChargePath.forCustomer(contactId), { method: POST, body }),
    onSuccess: () => client.invalidateQueries({ queryKey: [ChargePath.list] }),
  });
}

/** Send, "Recebi", undo and cancel share one shape; each reloads the pending list. */
export function useChargeAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; action: ChargeAction }) =>
      api(ChargePath.act(input.id, input.action), { method: POST, body: {} }),
    onSettled: () => client.invalidateQueries({ queryKey: [ChargePath.list] }),
  });
}
