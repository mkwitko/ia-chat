import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Answered } from '../results/insights-api';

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
/** What the server suggests from what is going wrong (H-285). */
export interface ChatTip {
  key: string;
  text: string;
  prompt?: string;
  link?: ScreenLink;
}
export interface ProposedChange {
  change: Record<string, unknown>;
  title: string;
  before: string;
  after: string;
  /** The screen where the change shows up (H-280). */
  link: ScreenLink;
}
/** Part of the agenda, conversations or charges, shown and never sent back to the chat (H-287). */
export interface ChatList {
  title: string;
  lines: string[];
}
export interface ChatReply {
  reply: string;
  changes: ProposedChange[];
  links: ScreenLink[];
  lists: ChatList[];
  /** Answers of Resultados, worded by its own view (H-289). */
  answers: Answered[];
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
  queryFn: () => api<{ gaps: ConfigGap[]; tips: ChatTip[] }>(GAPS),
};
export const useConfigGaps = (enabled = true) => useQuery({ ...gapsQuery, enabled });

export const askChat = (messages: ChatLine[]) =>
  api<ChatReply>(`${BASE}/chat`, { method: POST, body: { messages } });

/** With an `error`, only the first `applied` ones went in. */
export interface Applied {
  applied: number;
  error?: string;
}
export const applyChanges = (changes: Record<string, unknown>[]) =>
  api<Applied>(`${BASE}/apply`, { method: POST, body: { changes } });

export const dismissTip = (key: string) =>
  api(`${BASE}/tips/dismiss`, { method: POST, body: { key } });

export const reportDiscard = (changes: readonly ProposedChange[]) =>
  api(`${BASE}/discard`, {
    method: POST,
    body: { kinds: changes.map((one) => one.change.kind) },
  });

export const transcribe = (audio: string) =>
  api<{ text: string }>(`${BASE}/transcribe`, { method: POST, body: { audio } });
