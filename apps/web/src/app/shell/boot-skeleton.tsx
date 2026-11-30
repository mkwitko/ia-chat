import { CircleAlert, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CardSkeleton, ListSkeleton, Skeleton } from '@/components/ui/skeleton';
import { BootCopy } from '@/copy';
import { BOOT_STALL_MS, useDelayedFlag } from '@/lib/use-delayed-flag';

const NAV_ITEMS = 6;
const TAB_ITEMS = 5;

/** The wait went on too long: say so and offer the way out instead of spinning forever. */
function Stalled() {
  return (
    <div
      role="alert"
      className="mx-4 mt-4 grid justify-items-start gap-3 rounded-xl border bg-card p-5"
    >
      <p className="flex items-start gap-2.5 font-semibold">
        <CircleAlert className="mt-0.5 size-5 shrink-0 text-attention" aria-hidden="true" />
        {BootCopy.stalled}
      </p>
      <Button
        variant="outline"
        onClick={() => {
          window.location.reload();
        }}
      >
        <RotateCw className="size-4" aria-hidden="true" />
        {BootCopy.retry}
      </Button>
    </div>
  );
}

/** Same frame as `AppShell` (sidebar from md up, tab bar on the phone), content as a skeleton. */
export function AppBootSkeleton() {
  const stalled = useDelayedFlag(true, BOOT_STALL_MS);
  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-0 flex-1">
        <div
          aria-hidden="true"
          className="hidden w-64 shrink-0 flex-col gap-2 border-r bg-card px-3 py-4 md:flex"
        >
          <Skeleton className="mb-3 h-9 w-3/5" />
          {Array.from({ length: NAV_ITEMS }, (_, index) => (
            <Skeleton key={index} className="h-10 w-full" />
          ))}
        </div>
        <main className="min-w-0 flex-1 overflow-y-auto pb-20 md:px-8 md:pt-8 md:pb-0 xl:px-12">
          <div className="px-4 pt-5 pb-4 md:px-0 md:pt-0 md:pb-6">
            <Skeleton className="h-7 w-40" />
          </div>
          {stalled ? <Stalled /> : <ListSkeleton />}
        </main>
      </div>
      <div
        aria-hidden="true"
        className="fixed inset-x-0 bottom-0 grid grid-cols-5 gap-2 border-t bg-card px-3 py-3 pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {Array.from({ length: TAB_ITEMS }, (_, index) => (
          <Skeleton key={index} className="mx-auto size-8" />
        ))}
      </div>
    </div>
  );
}

/** Pages outside the shell (invite links, start): one card in the page column. */
export function PageBootSkeleton() {
  const stalled = useDelayedFlag(true, BOOT_STALL_MS);
  return (
    <main className="mx-auto w-full max-w-md py-6">{stalled ? <Stalled /> : <CardSkeleton />}</main>
  );
}
