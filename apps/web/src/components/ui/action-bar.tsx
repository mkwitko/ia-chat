import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface ActionBarProps {
  /** Left: the way back. */
  start?: ReactNode;
  /** Middle, only when needed: a short status or what is missing. */
  center?: ReactNode;
  /** Right: the main action (and a quiet secondary one before it). */
  end: ReactNode;
  /** Stuck to the bottom of the screen (the setup guide). */
  sticky?: boolean;
  className?: string;
}

/**
 * The panel's one footer of actions (owner, 02/12/2026): back on the left, the main action on the
 * right, a short text in the middle when it helps. On the phone the text goes on top.
 */
export function ActionBar({
  start,
  center,
  end,
  sticky = false,
  className,
}: Readonly<ActionBarProps>) {
  return (
    <div
      className={cn(
        'grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 sm:grid-cols-[1fr_auto_1fr]',
        sticky &&
          'sticky bottom-[4.5rem] z-30 border-t bg-card/90 px-4 py-3 backdrop-blur md:bottom-0 md:px-8',
        className,
      )}
    >
      {center && (
        <div className="col-span-2 min-w-0 text-center text-sm sm:col-span-1 sm:col-start-2 sm:row-start-1">
          {center}
        </div>
      )}
      <div className="justify-self-start sm:col-start-1 sm:row-start-1">{start}</div>
      <div className="flex items-center gap-2 justify-self-end sm:col-start-3 sm:row-start-1">
        {end}
      </div>
    </div>
  );
}
