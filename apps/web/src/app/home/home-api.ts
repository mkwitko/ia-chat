import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { HOME_KEY } from '../customers/customers-api';
import type { CustomerSummary } from '../customers/customers-types';
import type { ConversationSummary } from '../inbox/inbox-api';
import type { RecoveredFigure } from '../results/recovered';

// Mirrors GET /api/home; the web does not import server code.

export interface HomeAppointment {
  id: string;
  startsAt: string;
  status: string;
  contactId: string;
  patientName: string | null;
  serviceName: string;
}

export interface EndingPackage {
  id: string;
  contactId: string;
  contactName: string | null;
  name: string;
  sessions: number;
  remaining: number;
}

/** H-134: a client answered "Poderia melhorar"; it stays until someone closes it. */
export interface UnhappyVisit {
  id: string;
  contactId: string;
  conversationId: string | null;
  patientName: string | null;
  answeredAt: string;
}

export interface HomeView {
  timezone: string;
  /** `conversations` is the same count as Resultados' "Conversas" (active this month). */
  month: {
    contacts: number;
    conversations: number;
    booked: number;
    awaiting: number;
    cancelled: number;
  };
  recovered: RecoveredFigure;
  attention: {
    conversations: ConversationSummary[];
    drafts: number;
    unanswered: number;
    toMark: HomeAppointment[];
    endingPackages: EndingPackage[];
    unhappy: UnhappyVisit[];
  };
  today: HomeAppointment[];
  toConfirm: HomeAppointment[];
  notBooked: { count: number; recoverable: number; items: CustomerSummary[] };
  /** Someone of the account already closed the "first booking" card. */
  firstBookingSeen: boolean;
}

export const useHome = () =>
  useQuery({ queryKey: HOME_KEY, queryFn: () => api<HomeView>('/api/home') });

const POST = 'POST';

/** Closes the "first booking" card for the whole account (round 3: was per browser). */
export function useFirstBookingSeen() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ seen: boolean }>('/api/home/first-booking-seen', { method: POST }),
    onSettled: () => client.invalidateQueries({ queryKey: HOME_KEY }),
  });
}

/** H-134: closes the "Poderia melhorar" item for the whole account. */
export function useUnhappySeen() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ seen: boolean }>(`/api/home/unhappy/${id}/seen`, { method: POST }),
    onSettled: () => client.invalidateQueries({ queryKey: HOME_KEY }),
  });
}
