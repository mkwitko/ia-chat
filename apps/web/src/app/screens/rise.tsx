import type { ReactNode } from 'react';
import * as m from 'motion/react-m';
import { SPRING } from '@/lib/motion';

const STAGGER_S = 0.04;
const MAX_STEPS = 8;
const OFFSET_PX = 12;
const EXIT_SCALE = 0.97;

interface RiseProps {
  /** Position in the list: each item settles a beat after the one before (capped). */
  index?: number;
  className?: string;
  children: ReactNode;
}

const delayOf = (index: number) => Math.min(index, MAX_STEPS) * STAGGER_S;

/** A list item that fades and slides up in; the stagger stops growing after a few items. */
export function RiseItem({ index = 0, className, children }: Readonly<RiseProps>) {
  return (
    <m.li
      className={className}
      initial={{ opacity: 0, y: OFFSET_PX }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: EXIT_SCALE }}
      transition={{ ...SPRING, delay: delayOf(index) }}
    >
      {children}
    </m.li>
  );
}

/** A block of a screen that fades and slides up in, same rhythm as `RiseItem`. */
export function RiseBlock({ index = 0, className, children }: Readonly<RiseProps>) {
  return (
    <m.div
      className={className}
      initial={{ opacity: 0, y: OFFSET_PX }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: EXIT_SCALE }}
      transition={{ ...SPRING, delay: delayOf(index) }}
    >
      {children}
    </m.div>
  );
}
