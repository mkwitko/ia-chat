import { GoogleSyncCopy as Copy } from './google-sync-copy';

// Mirrors apps/api/src/agenda/google-sync-route.ts; the web does not import server code.

export const SyncStatus = { done: 'done', pending: 'pending', off: 'off' } as const;
export type SyncReply =
  | { status: typeof SyncStatus.done; updated: number; open: number }
  | { status: typeof SyncStatus.pending }
  | { status: typeof SyncStatus.off };

/** What the professional reads after "Atualizar": what still differs comes first. */
export function syncMessage(reply: SyncReply): string {
  if (reply.status === SyncStatus.pending) return Copy.pending;
  if (reply.status === SyncStatus.off) return Copy.done;
  if (reply.open > 0) return Copy.open(reply.open);
  return reply.updated > 0 ? Copy.updated(reply.updated) : Copy.done;
}
