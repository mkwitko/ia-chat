import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Mirrors apps/api/src/notifications/switch-routes.ts (H-290).

const PATH = '/api/notifications/message-switches';
export const SWITCHES_KEY = [PATH];

export interface MessageSwitches {
  confirmation: boolean;
  reminders: boolean;
  /** H-303: the notices to the professional that are on (packages/core/src/notices.ts). */
  notices: string[];
}

export const useMessageSwitches = () =>
  useQuery({ queryKey: SWITCHES_KEY, queryFn: () => api<MessageSwitches>(PATH) });

export function useSaveMessageSwitch() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<MessageSwitches>) =>
      api<MessageSwitches>(PATH, { method: 'PUT', body }),
    // The times come back with the switch when there was none.
    onSuccess: () => client.invalidateQueries(),
  });
}
