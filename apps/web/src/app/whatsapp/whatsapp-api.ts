import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Mirrors apps/api/src/whatsapp/*; the web does not import server code.

export const ChannelStatus = {
  pending: 'pending',
  connected: 'connected',
  disconnected: 'disconnected',
  restricted: 'restricted',
  removed: 'removed',
} as const;
export type ChannelStatus = (typeof ChannelStatus)[keyof typeof ChannelStatus];

export interface FriendlyError {
  message: string;
  action: string;
}

/** E-24b: where the import of the WhatsApp Business app's history stands. */
export const HistoryState = {
  none: 'none',
  offered: 'offered',
  expired: 'expired',
  requested: 'requested',
  declined: 'declined',
  unavailable: 'unavailable',
  done: 'done',
} as const;
export type HistoryState = (typeof HistoryState)[keyof typeof HistoryState];

export interface HistoryImport {
  state: HistoryState;
  /** ISO time until which Meta lets us ask for it; only while offered. */
  expiresAt: string | null;
  progress: number | null;
}

export interface WhatsappChannel {
  status: ChannelStatus;
  displayPhone: string | null;
  coexistence: boolean;
  ready: boolean;
  /** Spec 03 step 3: a card is on the client's WhatsApp account at Meta. */
  history: HistoryImport;
  error: FriendlyError | null;
}

export interface WhatsappStatus {
  available: boolean;
  /** Public ids for the Facebook SDK; present only when the connection is available. */
  appId?: string;
  configId?: string;
  channel: WhatsappChannel | null;
}

export interface SignupResult {
  code: string;
  /** Absent when Meta's popup did not send it in time: the API finds it from the token. */
  wabaId?: string;
  phoneNumberId?: string;
  coexistence: boolean;
}

/** Error codes the API sends for this flow. */
export const WhatsappError = {
  taken: 'whatsapp_taken',
  failed: 'whatsapp_failed',
} as const;

const BASE = '/api/whatsapp';
const POST = 'POST';

export const useWhatsappStatus = () =>
  useQuery({ queryKey: [BASE], queryFn: () => api<WhatsappStatus>(BASE) });

function useWrite<T>(call: (input: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: call,
    onSettled: () => client.invalidateQueries({ queryKey: [BASE] }),
  });
}

export const useFinishSignup = () =>
  useWrite((result: SignupResult) => api(`${BASE}/connect`, { method: POST, body: result }));

export const useRetrySetup = () => useWrite(() => api(`${BASE}/retry`, { method: POST, body: {} }));

const HISTORY = `${BASE}/history-import`;

export const useDecideHistory = () =>
  useWrite((authorize: boolean) => api(HISTORY, { method: POST, body: { authorize } }));

/** "IA sugere" over the imported history: how many frequent questions went to the assistant's list. */
export const useSuggestFromHistory = () =>
  useMutation({
    mutationFn: () => api<{ added: number }>(`${HISTORY}/suggestions`, { method: POST, body: {} }),
  });
