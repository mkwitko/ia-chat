import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { notifyError } from '@/lib/notify';
import { useEndAccess, type AccessGrant } from './access-api';
import { AccessCopy as Copy } from './access-copy';
import { countdown } from './operator-time';

const TICK_MS = 30_000;

/** Re-renders every half minute so the countdown stays true while the screen is open. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, TICK_MS);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return now;
}

/** The grant in force: how long is left, why it was asked, and the button to end it early. */
export function ActiveGrant({
  tenantId,
  grant,
}: Readonly<{ tenantId: string; grant: AccessGrant }>) {
  const end = useEndAccess();
  const left = countdown(grant.expiresAt, useNow());
  return (
    <div className="grid gap-2 rounded-lg bg-jade-soft p-4 text-jade-ink">
      <p role="status" className="font-semibold">
        {Copy.active.title}
        {left && <span className="font-normal"> · {Copy.active.left(left)}</span>}
      </p>
      <p className="text-sm">{Copy.active.until(grant.expiresAt)}</p>
      <p className="text-sm">{Copy.active.reason(grant.reason)}</p>
      <Button
        type="button"
        variant="outline"
        className="w-fit"
        pending={end.isPending}
        onClick={() => {
          end.mutate(tenantId, {
            onSuccess: () => toast.success(Copy.active.ended),
            onError: () => notifyError(Copy.active.endFailed),
          });
        }}
      >
        {Copy.active.end}
      </Button>
    </div>
  );
}
