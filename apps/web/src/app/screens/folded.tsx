import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';

/** A titled block that starts folded (or open, when `open`): secondary content one tap away, never in the way. */
export function Folded({
  title,
  count,
  open,
  children,
}: Readonly<{ title: string; count: number; open?: boolean; children: ReactNode }>) {
  return (
    <details className="group pt-4" open={open}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 text-lg font-semibold md:px-0 [&::-webkit-details-marker]:hidden">
        <span className="text-pretty">
          {title} <span className="font-normal text-muted-foreground tabular-nums">({count})</span>
        </span>
        <ChevronDown
          className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
          aria-hidden="true"
        />
      </summary>
      <div className="pt-2">{children}</div>
    </details>
  );
}
