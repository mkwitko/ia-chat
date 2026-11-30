import { ChevronDown, CircleAlert, RotateCw, Settings } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  AgendaSkeleton,
  CardSkeleton,
  ListSkeleton,
  Skeleton,
  SummaryRowsSkeleton,
} from '@/components/ui/skeleton';
import { BootCopy, NavCopy } from '@/copy';
import { BOOT_STALL_MS, useDelayedFlag } from '@/lib/use-delayed-flag';
import { Route } from '@/routes';
import { MetricGridSkeleton } from '../results/metric';
import { NAV_ITEMS } from './nav-items';
import { readCollapsed } from './use-sidebar';
import { hiddenClass, ICON_PILL, itemClass, NAV_FRAME, TenantHeader } from './navigation';

/** The wait went on too long: say so and offer the way out instead of spinning forever. */
function Stalled() {
  return (
    <div
      role="alert"
      className="mx-4 mt-4 grid justify-items-start gap-3 rounded-xl bg-card shadow-card p-5"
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

// Outside the router's render (and in tests), so the address is read directly.
const NO_DOM = 'undefined';
const currentPath = () => (typeof location === NO_DOM ? '' : location.pathname);

const isAt = (path: string, route: string) => path === route || path.startsWith(`${route}/`);

/** Each screen's own skeleton, so the boot frame already has the shape of what is coming. */
function RouteSkeleton({ path }: Readonly<{ path: string }>): ReactNode {
  if (isAt(path, Route.conversations)) return <ListSkeleton />;
  if (isAt(path, Route.agenda)) return <AgendaSkeleton />;
  if (path === Route.customers) return <ListSkeleton avatar={false} />;
  if (isAt(path, Route.results)) return <MetricGridSkeleton />;
  if (isAt(path, Route.more))
    return (
      <div className="md:max-w-2xl">
        <SummaryRowsSkeleton />
      </div>
    );
  return <CardSkeleton />;
}

/** The real navigation, labels and icons, inert until the session is known. */
function StaticNav({ path }: Readonly<{ path: string }>) {
  return (
    <div aria-hidden="true" data-collapsed={readCollapsed(path)} className={NAV_FRAME}>
      <TenantHeader />
      <div className="md:grid md:gap-0.5">
        <ul className="grid grid-cols-5 md:flex md:flex-col md:gap-0.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            // Resultados shows for the owner; the rare receptionist sees it go once loaded.
            <li key={to} className={hiddenClass(to, true)}>
              <span className={itemClass({ isActive: isAt(path, to) })}>
                <span className={ICON_PILL}>
                  <Icon
                    className="size-[22px] md:size-[18px]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </span>
                <span className="rail:sr-only">{label}</span>
              </span>
            </li>
          ))}
        </ul>
        <span className="hidden min-h-11 items-center gap-3 px-3.5 text-sm text-muted-foreground md:flex rail:justify-center rail:px-0">
          <Settings className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          <span className="flex-1 rail:hidden">{NavCopy.settings}</span>
          <ChevronDown className="size-4 rail:hidden" aria-hidden="true" />
        </span>
      </div>
    </div>
  );
}

/** Same frame as `AppShell` (sidebar from md up, tab bar on the phone), content as a skeleton. */
export function AppBootSkeleton() {
  const stalled = useDelayedFlag(true, BOOT_STALL_MS);
  const path = currentPath();
  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-0 flex-1">
        <StaticNav path={path} />
        <main className="min-w-0 flex-1 overflow-y-auto pb-20 md:px-8 md:pt-8 md:pb-0 xl:px-12">
          <div className="px-4 pt-5 pb-4 md:px-0 md:pt-0 md:pb-6">
            <Skeleton className="h-7 w-40" />
          </div>
          {stalled ? <Stalled /> : <RouteSkeleton path={path} />}
        </main>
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
