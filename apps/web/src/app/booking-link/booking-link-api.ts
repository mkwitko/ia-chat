import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Slot } from '../agenda/agenda-api';

// H-83: mirrors apps/api/src/booking-link/public-routes.ts. The token stays in the page's
// fragment and goes to the API only in the request body.

const VIEW = '/api/booking-link/view';
const SLOTS = '/api/booking-link/slots';
const BOOK = '/api/booking-link/book';
const POST = 'POST';
const HASH = /^#/;

export const LinkState = { open: 'open', closed: 'closed' } as const;
export const DEPOSIT_REQUIRED = 'deposit_required';
export const SLOT_TAKEN = 'slot_taken';

export interface LinkService {
  id: string;
  name: string;
  minutes: number;
  /** Null when the specialty forbids showing prices. */
  priceCents: number | null;
  /** Booked on WhatsApp, where the Pix code of the deposit goes. */
  deposit: boolean;
}

export interface Booked {
  startsAt: string;
  serviceName: string;
}

export interface LinkView {
  business: string;
  timezone: string;
  whatsapp: string | null;
  services: LinkService[];
  booked: Booked | null;
  state: string;
}

export const tokenOfPage = () => window.location.hash.replace(HASH, '');

export function useLinkView(token: string) {
  return useQuery({
    queryKey: [VIEW, token],
    queryFn: () => api<LinkView>(VIEW, { method: POST, body: { token } }),
    retry: false,
    staleTime: Infinity,
  });
}

export function useLinkSlots(token: string, serviceId: string | undefined) {
  return useQuery({
    queryKey: [SLOTS, token, serviceId],
    queryFn: () => api<{ slots: Slot[] }>(SLOTS, { method: POST, body: { token, serviceId } }),
    enabled: serviceId !== undefined,
    retry: false,
  });
}

export interface BookInput {
  key: string;
  serviceId: string;
  startsAt: string;
  professionalId: string;
}

export function useBookThroughLink(token: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: BookInput) =>
      api<{ booked: Booked }>(BOOK, { method: POST, body: { token, ...input } }),
    // A slot taken meanwhile disappears; a closed or used link shows its state.
    onError: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: [SLOTS, token] }),
        client.invalidateQueries({ queryKey: [VIEW, token] }),
      ]),
  });
}

/** wa.me wants digits only. */
export const whatsappUrl = (phone: string) => `https://wa.me/${phone.replaceAll(/\D/g, '')}`;
