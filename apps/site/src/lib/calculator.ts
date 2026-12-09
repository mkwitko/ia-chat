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
  empty: 'empty',
  fraction: 'fraction',
  negative: 'negative',
  over: 'over',
} as const;
export type FieldIssue = (typeof FieldIssue)[keyof typeof FieldIssue];

/** Only an accepted field carries a value, so a field with a problem can never feed the total. */
export type FieldReading =
  | { issue: typeof FieldIssue.none; value: number }
  | { issue: Exclude<FieldIssue, typeof FieldIssue.none> };

const NO_HINT = '';
export const NEGATIVE_HINT = 'Use um número a partir de 0.';
export const INVALID_HINT = 'Digite só números.';
export const EMPTY_HINT = 'Preencha este campo.';
export const FRACTION_HINT = 'Use só números inteiros.';
/** In the bottom bar while any field has a problem; the last valid total stays beside it, dimmed. */
export const FIX_FIELD = 'Corrija o campo destacado';

const CURRENCY = /R\$|\s/g;
const DECIMAL_COMMA = ',';
const THOUSANDS_DOT = /\./g;
const DOTTED_THOUSANDS = /^\d{1,3}(\.\d{3})+$/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

/**
 * Reads a Brazilian amount as typed: "250", "250,00", "1.250,50", "R$ 250". NaN when it is not a
 * number.
 */
export function parseReais(text: string): number {
  let value = text.replace(CURRENCY, '');
  if (value.includes(DECIMAL_COMMA)) {
    value = value.replace(THOUSANDS_DOT, '').replace(DECIMAL_COMMA, '.');
  } else if (DOTTED_THOUSANDS.test(value)) {
    value = value.replace(THOUSANDS_DOT, '');
  }
  return PLAIN_NUMBER.test(value) ? Number(value) : Number.NaN;
}

/** An amount in reais: cents are fine, so only empty, invalid, negative and over are problems. */
export function readReais(text: string, max: number): FieldReading {
  const reading = readField(parseReais(text), max, text);
  if (reading.issue !== FieldIssue.fraction) return reading;
  return { value: parseReais(text), issue: FieldIssue.none };
}

/** What a number field holds; `badInput` is the browser saying the text typed is not a number. */
export interface TypedNumber {
  valueAsNumber: number;
  text: string;
  badInput: boolean;
}

/** A count field: letters the browser rejected read as invalid, not as empty. */
export function readCount(typed: TypedNumber, max: number): FieldReading {
  if (typed.badInput) return { issue: FieldIssue.invalid };
  return readField(typed.valueAsNumber, max, typed.text);
}

/**
 * Accepts what the visitor typed only as a whole number inside 0..max. `raw` is NaN when empty or
 * not a number; `text` (the field's raw string) tells those two apart.
 */
export function readField(raw: number, max: number, text = ''): FieldReading {
  if (Number.isNaN(raw)) {
    return { issue: text.trim().length === 0 ? FieldIssue.empty : FieldIssue.invalid };
  }
  if (raw < 0) return { issue: FieldIssue.negative };
  if (raw > max) return { issue: FieldIssue.over };
  return Number.isInteger(raw)
    ? { value: raw, issue: FieldIssue.none }
    : { issue: FieldIssue.fraction };
}

export type CalculatorReadings = Record<keyof CalculatorInput, FieldReading>;

export interface CalculatorSnapshot {
  input: CalculatorInput;
  result: CalculatorResult;
}

/**
 * What the total, the bottom bar and the breakdown show. Computed only when every field was
 * accepted as typed; otherwise the last valid snapshot stays, marked stale (shown dimmed).
 */
export function nextSnapshot(
  readings: CalculatorReadings,
  last: CalculatorSnapshot,
): { snapshot: CalculatorSnapshot; stale: boolean } {
  const { unansweredMessages, bookingPercent, noShows, consultReais } = readings;
  if (
    unansweredMessages.issue !== FieldIssue.none ||
    bookingPercent.issue !== FieldIssue.none ||
    noShows.issue !== FieldIssue.none ||
    consultReais.issue !== FieldIssue.none
  ) {
    return { snapshot: last, stale: true };
  }
  const input = {
    unansweredMessages: unansweredMessages.value,
    bookingPercent: bookingPercent.value,
    noShows: noShows.value,
    consultReais: consultReais.value,
  };
  return { snapshot: { input, result: lostRevenue(input) }, stale: false };
}

/** The sentence under a field; empty when the value was accepted as typed. `unit` goes around the limit. */
export function fieldHint(issue: FieldIssue, max: number, unit: (limit: string) => string): string {
  switch (issue) {
    case FieldIssue.none:
      return NO_HINT;
    case FieldIssue.invalid:
      return INVALID_HINT;
    case FieldIssue.empty:
      return EMPTY_HINT;
    case FieldIssue.fraction:
      return FRACTION_HINT;
    case FieldIssue.negative:
      return NEGATIVE_HINT;
    case FieldIssue.over:
      return `Use no máximo ${unit(formatCount(max))}.`;
    default:
      return issue satisfies never;
  }
}

/** How many sessions at `sessionCents` cover a monthly fee (rounded up); null without a price. */
export function sessionsToPay(monthlyCents: number, sessionCents: number): number | null {
  return sessionCents > 0 ? Math.ceil(monthlyCents / sessionCents) : null;
}
