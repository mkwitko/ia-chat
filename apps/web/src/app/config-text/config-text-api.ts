import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

// H-109. Mirrors apps/api/src/config-text/routes.ts; the change objects are opaque here: they go
// back to "Aplicar" exactly as the proposal sent them.

export interface ProposedChange {
  change: Record<string, unknown>;
  title: string;
  before: string;
  after: string;
}

export interface NotUnderstood {
  message: string;
  links: { label: string; to: string }[];
}

export type Proposal = { changes: ProposedChange[] } | { unsupported: NotUnderstood };

const PROPOSE = '/api/config-by-text/propose';
const APPLY = '/api/config-by-text/apply';
const POST = 'POST';

export const useProposeConfig = () =>
  useMutation({
    mutationFn: (text: string) => api<Proposal>(PROPOSE, { method: POST, body: { text } }),
  });

/** Everything the changes touched: the screens read fresh data afterwards. */
export function useApplyConfig() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (changes: Record<string, unknown>[]) =>
      api<{ applied: number }>(APPLY, { method: POST, body: { changes } }),
    onSuccess: () => client.invalidateQueries(),
  });
}
