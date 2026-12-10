// Roadmap "Medição estável": a pass rate from 40–70 conversations swings by chance. The 95%
// Wilson interval says how far; two runs whose intervals overlap are not shown to differ.

export interface Interval {
  low: number;
  high: number;
}

const Z = 1.96; // 95%
const Z2 = Z * Z;
const HALF = 0.5;
const QUARTER = 0.25;
const HALF_Z2 = Z2 * HALF;
const QUARTER_Z2 = Z2 * QUARTER;
const PERCENT = 100;
const NO_DATA: Interval = { low: 0, high: 1 };

export function wilson(passed: number, total: number): Interval {
  if (!total) return NO_DATA;
  const p = passed / total;
  const scale = 1 + Z2 / total;
  const center = (p + HALF_Z2 / total) / scale;
  const half = (Z * Math.sqrt((p * (1 - p)) / total + QUARTER_Z2 / (total * total))) / scale;
  return { low: Math.max(0, center - half), high: Math.min(1, center + half) };
}

export const overlaps = (a: Interval, b: Interval): boolean => a.low <= b.high && b.low <= a.high;

const pct = (value: number) => String(Math.round(value * PERCENT));

/** "40/68 (59%, faixa 47–70%)". */
export function rateText(passed: number, total: number): string {
  const { low, high } = wilson(passed, total);
  const rate = total ? pct(passed / total) : '0';
  return `${String(passed)}/${String(total)} (${rate}%, faixa ${pct(low)}–${pct(high)}%)`;
}
