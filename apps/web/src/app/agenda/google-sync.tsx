import { useIsFetching, useMutation, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { notifyError } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { DIAGNOSES_KEY } from '../diagnosis/diagnosis-api';
import { Path } from './agenda-api';
import { GoogleSyncCopy as Copy } from './google-sync-copy';
import { syncMessage, type SyncReply } from './google-sync-model';

const SYNC_PATH = '/api/agenda/google-sync';

/**
 * Compares the agenda with Google now (H-237), then reloads what is on screen. The reload happens
 * even when Google fails: our own agenda may still have news.
 */
function useGoogleSync() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<SyncReply>(SYNC_PATH, { method: 'POST', body: {} }),
    onSuccess: (reply) => toast.success(syncMessage(reply)),
    onError: () => notifyError(Copy.failed),
    onSettled: () =>
      Promise.all(
        [[Path.agenda], DIAGNOSES_KEY].map((queryKey) => client.invalidateQueries({ queryKey })),
      ),
  });
}

/** "Atualizar": the word on the computer, the icon alone on the phone; spins while it works. */
export function RefreshButton() {
  const sync = useGoogleSync();
  const loading = useIsFetching({ queryKey: [Path.agenda] }) > 0;
  const busy = sync.isPending || loading;
  return (
    <Button
      variant="outline"
      aria-label={Copy.label}
      title={Copy.label}
      disabled={sync.isPending}
      onClick={() => {
        sync.mutate();
      }}
    >
      <RefreshCw
        className={cn(busy && 'animate-spin motion-reduce:animate-none')}
        aria-hidden="true"
      />
      <span className="hidden md:inline">{sync.isPending ? Copy.working : Copy.action}</span>
    </Button>
  );
}
