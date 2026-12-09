import { DiagnosisSeverity } from '@app/db';
import { CRITICAL_RATE, MIN_BAD, MIN_SAMPLE, SPIKE_RATIO } from './thresholds.ts';

export interface Rate {
  bad: number;
  total: number;
}

/** The window and the tenant's own baseline for one signal. */
export interface Compared {
  window: Rate;
  baseline: Rate;
}

export const rateOf = ({ bad, total }: Rate): number => (total === 0 ? 0 : bad / total);

/**
 * A finding only when the window has a real sample, enough bad events, a rate above the floor, and
 * a rate well above what the tenant usually has (a tenant that always fails 30% is not "spiking").
 */
export function isSpike({ window, baseline }: Compared, floor: number): boolean {
  if (window.total < MIN_SAMPLE || window.bad < MIN_BAD) return false;
  const current = rateOf(window);
  if (current < floor) return false;
  const usual = baseline.total >= MIN_SAMPLE ? rateOf(baseline) : 0;
  return current >= usual * SPIKE_RATIO;
}

export const severityOf = ({ window }: Compared): DiagnosisSeverity =>
  rateOf(window) >= CRITICAL_RATE ? DiagnosisSeverity.critical : DiagnosisSeverity.warning;
