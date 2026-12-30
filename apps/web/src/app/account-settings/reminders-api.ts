import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { notifyError } from '@/lib/notify';
import { SWITCHES_KEY } from '../growth/message-switches-api';
import { NotificationsCopy as Copy } from './notifications-copy';

// Mirrors apps/api/src/notifications/reminder-routes.ts (the web does not import server code).

const PATH = '/api/notifications/reminders';
const KEY = [PATH];
const PUT = 'PUT';

export interface RemindersView {
  /** Minutes before the appointment, earliest first. */
  offsetsMinutes: number[];
  /** The texts the patient reads, with fictitious values. */
  preview: { confirmation: string; first: string; near: string };
}

export const useReminders = () =>
  useQuery({ queryKey: KEY, queryFn: () => api<RemindersView>(PATH) });

/** Saves at once; on failure the switches go back to what the server has. */
export function useSaveReminders() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (offsetsMinutes: number[]) =>
      api<RemindersView>(PATH, { method: PUT, body: { offsetsMinutes } }),
    onSuccess: async (data) => {
      client.setQueryData(KEY, data);
      // H-290: a time chosen turns the reminders on.
      await client.invalidateQueries({ queryKey: SWITCHES_KEY });
    },
    onError: () => notifyError(Copy.failed),
  });
}
