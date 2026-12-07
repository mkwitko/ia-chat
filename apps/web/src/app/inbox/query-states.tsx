import { CircleAlert, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InboxCopy } from './inbox-copy';

export { ListSkeleton } from '@/components/ui/skeleton';

/** RN-53 and Nielsen 9: what happened, what to do, and the button that does it. */
export function LoadError({
  message,
  hint = InboxCopy.retryHint,
  onRetry,
}: Readonly<{ message: string; hint?: string; onRetry: () => void }>) {
  return (
    <div
      role="alert"
      className="mx-4 mb-6 grid justify-items-center gap-3 rounded-xl border border-danger/40 bg-danger-soft p-6 text-center md:mx-0"
    >
      <p className="flex max-w-md items-start justify-center gap-2.5 font-semibold">
        <CircleAlert className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden="true" />
        {message}
      </p>
      <p className="text-muted-foreground">{hint}</p>
      <Button variant="outline" onClick={onRetry}>
        <RotateCw className="size-4" aria-hidden="true" />
        {InboxCopy.retry}
      </Button>
    </div>
  );
}
