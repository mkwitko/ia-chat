import { useEffect, useState } from 'react';

/** A skeleton only shows when the wait is long enough to notice; a fast load never flashes it. */
export const SKELETON_DELAY_MS = 150;
/** App boot: past this, spinning is no longer an answer, the person gets a way out. */
export const BOOT_STALL_MS = 8000;

/** Calls `onElapsed` after `ms`; returns the cancel. Kept apart from React so it is testable. */
export function startDelay(ms: number, onElapsed: () => void): () => void {
  const timer = setTimeout(onElapsed, ms);
  return () => {
    clearTimeout(timer);
  };
}

/** True once `active` has been true for `delayMs` without a break. */
export function useDelayedFlag(active: boolean, delayMs = SKELETON_DELAY_MS): boolean {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    if (!active) return;
    const cancel = startDelay(delayMs, () => {
      setElapsed(true);
    });
    return () => {
      cancel();
      setElapsed(false);
    };
  }, [active, delayMs]);
  return active && elapsed;
}
