import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Mirrors apps/api/src/assistant/playbook-routes.ts and core `playbook.ts` (H-74).

export const PLAYBOOK_MAX_STEPS = 8;
export const PLAYBOOK_MAX_STEP_CHARS = 160;

export interface PlaybookStep {
  text: string;
  enabled: boolean;
}
/** `steps: null` = never saved: the screen offers the area's ready roteiro. */
export interface PlaybookView {
  steps: PlaybookStep[] | null;
}

const PATH = '/api/assistant/playbook';
const KEY = [PATH];
const PUT = 'PUT';

export const usePlaybook = () =>
  useQuery({ queryKey: KEY, queryFn: () => api<PlaybookView>(PATH) });

export function useSavePlaybook() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (steps: PlaybookStep[]) =>
      api<PlaybookView>(PATH, { method: PUT, body: { steps } }),
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  });
}
