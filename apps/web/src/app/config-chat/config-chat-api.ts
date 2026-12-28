import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

// H-276. Mirrors apps/api/src/config-text/routes.ts; the change objects are opaque here: they go
// back to "Aplicar" exactly as the chat sent them.

export interface ScreenLink {
  label: string;
  to: string;
}
export interface ConfigGap {
  text: string;
  ask?: string;
  blocker: boolean;
  link: ScreenLink;
}
export interface ProposedChange {
  change: Record<string, unknown>;
  title: string;
  before: string;
  after: string;
  /** The screen where the change shows up (H-280). */
  link: ScreenLink;
}
export interface ChatReply {
  reply: string;
  changes: ProposedChange[];
  links: ScreenLink[];
}
export const ChatRole = { owner: 'owner', assistant: 'assistant' } as const;
export interface ChatLine {
  role: (typeof ChatRole)[keyof typeof ChatRole];
  text: string;
}

const BASE = '/api/config-by-text';
const GAPS = `${BASE}/gaps`;
const POST = 'POST';

export const gapsQuery = {
  queryKey: [GAPS],
  queryFn: () => api<{ gaps: ConfigGap[] }>(GAPS),
};
export const useConfigGaps = (enabled = true) => useQuery({ ...gapsQuery, enabled });

export const askChat = (messages: ChatLine[]) =>
  api<ChatReply>(`${BASE}/chat`, { method: POST, body: { messages } });

export const applyChanges = (changes: ProposedChange[]) =>
  api<{ applied: number }>(`${BASE}/apply`, {
    method: POST,
    body: { changes: changes.map((one) => one.change) },
  });

export const transcribe = (audio: string) =>
  api<{ text: string }>(`${BASE}/transcribe`, { method: POST, body: { audio } });
