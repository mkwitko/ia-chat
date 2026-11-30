import { formatCount, reaisToCents } from './money.ts';

const PERCENT = 100;
/** Upper bounds that keep the result readable; the form tells the visitor when it clamps. */
export const MAX_COUNT = 2_000;
export const MAX_REAIS = 100_000;

export interface CalculatorInput {
  /** Messages per month that arrive when nobody can answer quickly. */
  unansweredMessages: number;
  /** Of those, the share (0 to 100) that would book if answered at once. */
  bookingPercent: number;
  /** Appointments missed per month without a confirmation reminder. */
  noShows: number;
  /** What one appointment is worth, in reais. */
  consultReais: number;
}

export interface CalculatorResult {
  unansweredCents: number;
  noShowCents: number;
  totalCents: number;
}

/**
 * Revenue at risk per month. Every figure comes from the visitor's own inputs;
 * nothing here promises a result (RF-71).
 */
export function lostRevenue(input: CalculatorInput): CalculatorResult {
  const consultCents = reaisToCents(Math.max(0, input.consultReais));
  const bookings =
    (Math.max(0, input.unansweredMessages) * clampPercent(input.bookingPercent)) / PERCENT;
  const unansweredCents = Math.round(bookings * consultCents);
  const noShowCents = Math.round(Math.max(0, input.noShows) * consultCents);
  return { unansweredCents, noShowCents, totalCents: unansweredCents + noShowCents };
}

function clampPercent(value: number): number {
  return Math.min(PERCENT, Math.max(0, value));
}

export const FieldIssue = {
  none: 'none',
  invalid: 'invalid',
  negative: 'negative',
  over: 'over',
} as const;
export type FieldIssue = (typeof FieldIssue)[keyof typeof FieldIssue];

export interface FieldReading {
  /** The value the calculation uses: a whole number inside 0..max. */
  value: number;
  issue: FieldIssue;
}

const NO_HINT = '';
export const NEGATIVE_HINT = 'Use um número a partir de 0.';
export const INVALID_HINT = 'Digite só números.';

/** Turns what the visitor typed (NaN when empty or not a number) into a usable whole number. */
export function readField(raw: number, max: number): FieldReading {
  if (Number.isNaN(raw)) return { value: 0, issue: FieldIssue.invalid };
  if (raw < 0) return { value: 0, issue: FieldIssue.negative };
  const whole = Math.floor(raw);
  return whole > max
    ? { value: max, issue: FieldIssue.over }
    : { value: whole, issue: FieldIssue.none };
}

/** The sentence under a field; empty when the value was accepted as typed. `unit` goes around the limit. */
export function fieldHint(issue: FieldIssue, max: number, unit: (limit: string) => string): string {
  switch (issue) {
    case FieldIssue.none:
      return NO_HINT;
    case FieldIssue.invalid:
      return INVALID_HINT;
    case FieldIssue.negative:
      return NEGATIVE_HINT;
    case FieldIssue.over:
      return `Usamos no máximo ${unit(formatCount(max))}.`;
    default:
      return issue satisfies never;
  }
}
