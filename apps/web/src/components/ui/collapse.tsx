import { ChevronDown } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useId, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

const SHUT = { height: 0, opacity: 0 };
const SHOWN = { height: 'auto', opacity: 1 };

interface CollapseProps {
  summary: ReactNode;
  children: ReactNode;
  open?: boolean;
  className?: string;
  summaryClassName?: string;
}

/**
 * One fold for the whole panel ("Mais opções", the folded lists): the content slides open and shut
 * with the panel's spring instead of popping like a bare <details>.
 */
export function Collapse(props: Readonly<CollapseProps>) {
  const { summary, children, className, summaryClassName } = props;
  const [open, setOpen] = useState(props.open ?? false);
  const id = useId();
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        className={cn(
          'flex w-full cursor-pointer items-center justify-between gap-2 text-left',
          summaryClassName,
        )}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {summary}
        <FoldChevron open={open} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <m.div
            id={id}
            key="body"
            className="overflow-hidden"
            initial={SHUT}
            animate={SHOWN}
            exit={SHUT}
          >
            {children}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function FoldChevron({ open }: Readonly<{ open: boolean }>) {
  return (
    <ChevronDown
      className={cn(
        'size-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
        open && 'rotate-180',
      )}
      aria-hidden="true"
    />
  );
}
