import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { ChatRescheduleView } from './chat-reschedule';
import { unsentText } from './unsent-text';

// Mirrors the API (apps/api/src/conversations/view.ts); the web does not import server code.

export const InboxState = {
  awaitingApproval: 'awaiting_approval',
  needsYou: 'needs_you',
  human: 'human',
  assistant: 'assistant',
} as const;
export type InboxState = (typeof InboxState)[keyof typeof InboxState];

/** Why the conversation reached the owner; null once nobody is waiting on it. */
export const HandoffReason = { urgent: 'urgent', askedHuman: 'asked_human' } as const;
export type HandoffReason = (typeof HandoffReason)[keyof typeof HandoffReason];

export const Author = {
  patient: 'patient',
  assistant: 'assistant',
  professional: 'professional',
  system: 'system',
} as const;
export type Author = (typeof Author)[keyof typeof Author];

export const Control = { ai: 'ai', human: 'human' } as const;
export type Control = (typeof Control)[keyof typeof Control];

export const DraftAction = { approve: 'approve', edit: 'edit', discard: 'discard' } as const;
export type DraftAction = (typeof DraftAction)[keyof typeof DraftAction];

export type MessageType =
  | 'text'
  | 'audio'
  | 'image'
  | 'document'
  | 'sticker'
  | 'location'
  | 'interactive_reply'
  | 'template'
  | 'unsupported';

export interface ConversationSummary {
  id: string;
  name: string | null;
  phone: string | null;
  control: Control;
  state: InboxState;
  handoffReason: HandoffReason | null;
  unreadCount: number;
  lastMessage: {
    author: Author;
    type: MessageType;
    text: string | null;
    redacted: boolean;
    at: string;
  } | null;
}

export const MediaState = {
  pending: 'pending',
  stored: 'stored',
  unavailable: 'unavailable',
} as const;
export type MediaState = (typeof MediaState)[keyof typeof MediaState];

export interface MessageView {
  id: string;
  author: Author;
  type: MessageType;
  text: string | null;
  /** Audio, image or document (E-10); `url` only once the file is stored. */
  media: { state: MediaState; mime: string; url: string | null } | null;
  at: string;
  /** E-24b: from the WhatsApp history; read-only context. */
  imported: boolean;
  /** The owner wrote it in the WhatsApp Business app. */
  sentFromPhone: boolean;
  /** H-34: erased by the retention policy; H-271: or deleted on WhatsApp. */
  redacted: boolean;
  /** H-271: its author deleted it on WhatsApp. */
  deleted: boolean;
  /** H-271: the text corrects an earlier message. */
  edited: boolean;
}

export interface ControlEvent {
  at: string;
  to: Control;
  reason: string | null;
}

export interface PendingDraft {
  turnId: string;
  text: string;
  version: number;
  /** H-84: what approving also does ("agendar Avaliação, sexta-feira, 05/12, 15:00"); null: nothing. */
  action: string | null;
}

export interface ConversationDetail extends Omit<ConversationSummary, 'lastMessage'> {
  contactId: string;
  /** H-221: the professional marked the contact personal; the assistant never answers it. */
  personal: boolean;
  /** JOR-02: null before the first event. */
  journeyStage: JourneyStage | null;
  draft: PendingDraft | null;
  messages: MessageView[];
  events: ControlEvent[];
  /** H-227: moves the professional's chat made (oldest first). */
  reschedules: ChatRescheduleView[];
}

export const JourneyStage = {
  newContact: 'new_contact',
  interest: 'interest',
  serviceClarified: 'service_clarified',
  slotsOffered: 'slots_offered',
  bookingStarted: 'booking_started',
  booked: 'booked',
  confirmed: 'confirmed',
  attended: 'attended',
  followUp: 'follow_up',
} as const;
export type JourneyStage = (typeof JourneyStage)[keyof typeof JourneyStage];

const BASE = '/api/conversations';
const POST = 'POST';
export const LIST_KEY = ['conversations'];
export const detailKey = (id: string) => ['conversation', id];

export function useConversations() {
  return useQuery({ queryKey: LIST_KEY, queryFn: () => api<ConversationSummary[]>(BASE) });
}

export function useConversation(id: string) {
  return useQuery({
    queryKey: detailKey(id),
    queryFn: () => api<ConversationDetail>(`${BASE}/${id}`),
    enabled: id.length > 0,
  });
}

/** Refetches the list and the open conversation after any change. */
function useRefreshAfter(id: string) {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: LIST_KEY }),
      client.invalidateQueries({ queryKey: detailKey(id) }),
    ]);
}

export function useMarkRead(id: string) {
  const refresh = useRefreshAfter(id);
  return useMutation({
    mutationFn: () => api(`${BASE}/${id}/read`, { method: POST, body: {} }),
    onSuccess: refresh,
  });
}

export function useSetControl(id: string) {
  const refresh = useRefreshAfter(id);
  return useMutation({
    mutationFn: (to: Control) => api(`${BASE}/${id}/control`, { method: POST, body: { to } }),
    onSuccess: refresh,
  });
}

/** H-221: with the professional for good; "Devolver" unmarks it. */
export function useMarkPersonal(id: string) {
  const refresh = useRefreshAfter(id);
  return useMutation({
    mutationFn: () =>
      api(`${BASE}/${id}/control`, { method: POST, body: { to: Control.human, personal: true } }),
    onSuccess: refresh,
  });
}

export function useSendMessage(id: string) {
  const refresh = useRefreshAfter(id);
  return useMutation({
    mutationFn: (text: string) => api(`${BASE}/${id}/messages`, { method: POST, body: { text } }),
    // Here and not in the composer: it also runs after the person moved to another conversation.
    onSuccess: () => {
      unsentText.keep(id, '');
      return refresh();
    },
  });
}

export interface DraftDecision {
  action: DraftAction;
  turnId: string;
  text?: string;
}

export function useDecideDraft(id: string) {
  const refresh = useRefreshAfter(id);
  return useMutation({
    mutationFn: (body: DraftDecision) => api(`${BASE}/${id}/draft`, { method: POST, body }),
    // A stale draft (409) is also refreshed away: the panel then shows what is current.
    onSettled: refresh,
  });
}
