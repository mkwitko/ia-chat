import { BASELINE_MS, WINDOW_MS } from './thresholds.ts';

export interface Range {
  gte: Date;
  lt: Date;
}

/** Reads the same thing over the window (the last 24 h) and over the 7 days before it. */
export async function overPeriods<T>(
  now: Date,
  read: (range: Range) => Promise<T>,
): Promise<{ window: T; baseline: T }> {
  const windowStart = new Date(now.getTime() - WINDOW_MS);
  const baselineStart = new Date(windowStart.getTime() - BASELINE_MS);
  return {
    window: await read({ gte: windowStart, lt: now }),
    baseline: await read({ gte: baselineStart, lt: windowStart }),
  };
}
