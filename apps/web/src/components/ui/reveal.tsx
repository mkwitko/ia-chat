import * as m from 'motion/react-m';
import type { ComponentProps } from 'react';

const STEP_SECONDS = 0.04;
const MAX_STAGGERED = 8;
const OFFSET_PX = 8;

/**
 * A list item that fades and slides in on mount, with a small stagger for the first rows (later ones
 * appear together, so a long list never makes anyone wait). Reduced motion: opacity only.
 */
export function RevealItem({
  index = 0,
  ...props
}: Readonly<{ index?: number } & ComponentProps<typeof m.li>>) {
  return (
    <m.li
      initial={{ opacity: 0, y: OFFSET_PX }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, MAX_STAGGERED) * STEP_SECONDS }}
      {...props}
    />
  );
}
