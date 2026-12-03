import type { ReactNode } from 'react';
import { Collapse } from '@/components/ui/collapse';

/** A titled block that starts folded (or open, when `open`): secondary content one tap away, never in the way. */
export function Folded({
  title,
  count,
  open,
  children,
}: Readonly<{ title: string; count: number; open?: boolean; children: ReactNode }>) {
  return (
    <Collapse
      className="pt-4"
      open={open ?? false}
      summaryClassName="min-h-11 px-4 text-lg font-semibold md:px-0"
      summary={
        <span className="text-pretty">
          {title} <span className="font-normal text-muted-foreground tabular-nums">({count})</span>
        </span>
      }
    >
      <div className="pt-2">{children}</div>
    </Collapse>
  );
}
