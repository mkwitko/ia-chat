import type { ReactNode } from 'react';
import { LoadingCopy } from '@/copy';
import { cn } from '@/lib/utils';
import { useDelayedFlag } from '@/lib/use-delayed-flag';

/**
 * RN-53: loading is a skeleton shaped like the content, with a text for screen readers.
 * Each skeleton keeps the size of what it stands in for, so the content arriving moves nothing.
 */

const LIST_ROWS = 5;
const SUMMARY_ROWS = 6;
const BUBBLES = 5;
const WEEK_DAYS = 7;
const AGENDA_ROWS = 4;
const STAT_CELLS = 4;
const CARD_LINES = 3;
const ALTERNATE = 2;
const TALL_BUBBLE = 2;
const BAR = 'block animate-pulse rounded-full bg-skeleton motion-reduce:animate-none';

/** One grey block; give it the size of the thing it replaces. */
export function Skeleton({ className }: Readonly<{ className?: string }>) {
  return <span aria-hidden="true" className={cn(BAR, className)} />;
}

/**
 * The status wrapper every skeleton shares. The screen-reader text is there from the first frame;
 * the grey blocks wait ~150 ms (kept invisible, so the space is already taken) and a fast load never
 * flashes them.
 */
export function LoadingFrame({
  className,
  children,
}: Readonly<{ className?: string; children: ReactNode }>) {
  const visible = useDelayedFlag(true);
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">{LoadingCopy}</span>
      <div aria-hidden="true" className={cn(className, !visible && 'invisible')}>
        {children}
      </div>
    </div>
  );
}

const range = (count: number) => Array.from({ length: count }, (_, index) => index);

/** Conversation, customer or deposit rows: two lines (72 px), with the avatar only where the rows have one. */
export function ListSkeleton({
  rows = LIST_ROWS,
  avatar = true,
}: Readonly<{ rows?: number; avatar?: boolean }>) {
  return (
    <LoadingFrame className="divide-y panel">
      {range(rows).map((index) => (
        <div key={index} className="flex min-h-[72px] items-center gap-3 px-4 py-2">
          {avatar && <Skeleton className="size-11 shrink-0 rounded-full" />}
          <span className="grid flex-1 gap-2">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-3 w-4/5" />
          </span>
        </div>
      ))}
    </LoadingFrame>
  );
}

/** A form or detail card: a title and a few lines of text. */
export function CardSkeleton({ lines = CARD_LINES }: Readonly<{ lines?: number }>) {
  return (
    <LoadingFrame className="mx-4 mb-6 grid gap-3 rounded-3xl bg-card p-5 shadow-card sm:p-6 md:mx-0">
      <Skeleton className="h-5 w-2/5" />
      {range(lines).map((index) => (
        <Skeleton key={index} className={index === lines - 1 ? 'h-4 w-3/5' : 'h-4 w-full'} />
      ))}
      <Skeleton className="mt-2 h-11 w-full sm:w-40" />
    </LoadingFrame>
  );
}

/** A settings summary: icon, label, value and the verb at the right (80 px rows, like `SummaryList`). */
export function SummaryRowsSkeleton({ rows = SUMMARY_ROWS }: Readonly<{ rows?: number }>) {
  return (
    <LoadingFrame className="divide-y overflow-hidden panel">
      {range(rows).map((index) => (
        <div key={index} className="flex min-h-20 items-center gap-4 px-4 py-3 md:px-5">
          <Skeleton className="size-5 shrink-0" />
          <span className="grid flex-1 gap-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3.5 w-3/5" />
          </span>
          <Skeleton className="h-4 w-14 shrink-0" />
        </div>
      ))}
    </LoadingFrame>
  );
}

/** Chat bubbles, patient on the left and answers on the right, at the real 85% width. */
export function ThreadSkeleton() {
  return (
    <LoadingFrame className="grid gap-3 px-4 py-4 md:px-6">
      {range(BUBBLES).map((index) => (
        <Skeleton
          key={index}
          className={cn(
            'h-12 w-[70%] max-w-xl rounded-2xl',
            index % ALTERNATE === 1 && 'justify-self-end',
            index === TALL_BUBBLE && 'h-20',
          )}
        />
      ))}
    </LoadingFrame>
  );
}

/** The week strip (7 days) above the appointment rows (64 px, like `AppointmentRow`). */
export function AgendaSkeleton() {
  return (
    <LoadingFrame className="grid gap-4">
      <div className="grid grid-cols-7 gap-1 px-4 md:px-0">
        {range(WEEK_DAYS).map((index) => (
          <Skeleton key={index} className="h-16 rounded-2xl" />
        ))}
      </div>
      <div className="divide-y panel">
        {range(AGENDA_ROWS).map((index) => (
          <div key={index} className="flex min-h-[64px] items-center gap-3 px-4 py-2">
            <Skeleton className="h-4 w-14 shrink-0" />
            <span className="grid flex-1 gap-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3.5 w-1/3" />
            </span>
          </div>
        ))}
      </div>
    </LoadingFrame>
  );
}

/** The tiles of numbers (label, big value, a line), like Início's day in numbers. */
/** `cellClassName` sizes the cells like the real ones (Início's tiles carry the day ring). */
export function StatSkeleton({
  cells = STAT_CELLS,
  cellClassName,
}: Readonly<{ cells?: number; cellClassName?: string }>) {
  return (
    <LoadingFrame className="grid grid-cols-2 gap-3 px-4 pb-8 md:auto-cols-fr md:grid-flow-col md:grid-cols-none md:px-0">
      {range(cells).map((index) => (
        <span
          key={index}
          className={cn(
            'grid min-h-32 content-start gap-3 rounded-2xl bg-card p-4 shadow-card last:odd:col-span-2 md:p-5 md:last:odd:col-span-1',
            cellClassName,
          )}
        >
          <Skeleton className="h-3.5 w-1/2" />
          <Skeleton className="h-10 w-1/3" />
          <Skeleton className="h-3.5 w-2/3" />
        </span>
      ))}
    </LoadingFrame>
  );
}
