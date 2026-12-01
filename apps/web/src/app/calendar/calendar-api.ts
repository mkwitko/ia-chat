import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { api } from '@/lib/api';
import { PROFESSIONAL_PARAM } from '../agenda/professional-api';

// Mirrors apps/api/src/calendar/*; the web does not import server code. H-45: each professional
// has their own Google; the page's `?profissional=` says whose (absent: the first).

export const CalendarState = {
  off: 'off',
  notConnected: 'not_connected',
  chooseCalendar: 'choose_calendar',
  connected: 'connected',
  needsReconnect: 'needs_reconnect',
} as const;
export type CalendarState = (typeof CalendarState)[keyof typeof CalendarState];

export interface CalendarStatus {
  state: CalendarState;
  calendarName: string | null;
}
export interface OwnedCalendar {
  id: string;
  name: string;
}

const BASE = '/api/calendar/google';
const Method = { post: 'POST', put: 'PUT', delete: 'DELETE' } as const;

/** The professional in the page's `?profissional=`, or undefined (the API takes the first). */
function useOwner(): string | undefined {
  return useSearchParams()[0].get(PROFESSIONAL_PARAM) ?? undefined;
}

const ownedPath = (path: string, owner: string | undefined) =>
  owner ? `${path}?${new URLSearchParams({ [PROFESSIONAL_PARAM]: owner }).toString()}` : path;

export const useCalendarStatus = () => {
  const owner = useOwner();
  return useQuery({
    queryKey: [BASE, owner],
    queryFn: () => api<CalendarStatus>(ownedPath(BASE, owner)),
  });
};

export interface FriendlyError {
  message: string;
  action: string;
}

/** Plain-language text for the reason Google sent the user back with (RF-85). */
export const useConnectError = (reason: string) =>
  useQuery({
    queryKey: [BASE, 'erro', reason],
    queryFn: () => api<FriendlyError>(`${BASE}/erro?motivo=${encodeURIComponent(reason)}`),
    retry: false,
  });

export const useOwnedCalendars = (enabled: boolean) => {
  const owner = useOwner();
  return useQuery({
    queryKey: [BASE, owner, 'calendars'],
    queryFn: () => api<{ calendars: OwnedCalendar[] }>(ownedPath(`${BASE}/calendars`, owner)),
    enabled,
    retry: false,
  });
};

export const useConnectGoogle = () => {
  const owner = useOwner();
  return useMutation({
    mutationFn: () =>
      api<{ url: string }>(ownedPath(`${BASE}/connect`, owner), { method: Method.post, body: {} }),
    // The consent happens on Google's page; it brings the user back to the panel.
    onSuccess: ({ url }) => {
      window.location.assign(url);
    },
  });
};

function useWrite<T>(call: (input: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: call,
    onSuccess: () => client.invalidateQueries({ queryKey: [BASE] }),
  });
}

export const useChooseCalendar = () => {
  const owner = useOwner();
  return useWrite((calendarId: string) =>
    api(ownedPath(`${BASE}/calendar`, owner), { method: Method.put, body: { calendarId } }),
  );
};
export const useDisconnectGoogle = () => {
  const owner = useOwner();
  return useWrite(() => api(ownedPath(BASE, owner), { method: Method.delete }));
};
