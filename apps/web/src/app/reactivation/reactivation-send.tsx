import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { confirmAction } from '@/components/ui/confirm-dialog';
import { formatCents } from '@/lib/money';
import { notifyError } from '@/lib/notify';
import {
  estimateCents,
  useSendReactivation,
  type ReactivationResult,
  type ReactivationView,
} from './reactivation-api';
import { ReactivationCopy as Copy } from './reactivation-copy';

/** Cost, the one send button and what happened, in plain words. */
export function SendBar({ view, ids }: Readonly<{ view: ReactivationView; ids: string[] }>) {
  const send = useSendReactivation();
  const count = ids.length;
  const run = async () => {
    const ok = await confirmAction({
      title: Copy.confirmTitle(count),
      body: Copy.confirmBody,
      confirm: Copy.send(count),
    });
    if (!ok) return;
    send.mutate(ids, {
      onSuccess: tell,
      onError: () => {
        notifyError(Copy.failed);
      },
    });
  };
  return (
    <div className="grid gap-2 rounded-lg border border-line-strong bg-card p-4">
      <p className="font-medium">{Copy.selected(count)}</p>
      <p className="text-sm text-muted-foreground">
        {Copy.cost(formatCents(estimateCents(count, view.unitMilliCents)))}
      </p>
      <Button
        className="w-full sm:w-fit"
        disabled={count === 0 || send.isPending}
        onClick={() => void run()}
      >
        {send.isPending ? Copy.sending : Copy.send(count)}
      </Button>
    </div>
  );
}

/** One toast per thing that needs the owner's attention; success first. */
function tell(result: ReactivationResult) {
  if (result.sent > 0) toast.success(Copy.done(result.sent));
  const skipped = result.not_eligible + result.no_conversation;
  if (skipped > 0) toast.message(Copy.skipped(skipped));
  if (result.human_control > 0) toast.message(Copy.held(result.human_control));
  if (result.channel_blocked > 0) notifyError(Copy.blocked);
  if (result.failed > 0) notifyError(Copy.failed);
}
