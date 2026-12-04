// H-85 Jev shadow: classification and calibration metrics, pure. An unanswered question (Jev
// failed or was slow) counts as wrong and is shown in its own column, never dropped.

export const NO_ANSWER = 'sem_resposta';
const BINS = 5;
const PERCENT = 100;
const F1_WEIGHT = 2;
const SQUARE = 2;
/** An unanswered forecast carries no information. */
const NO_INFORMATION = 0.5;

export interface ChoicePair {
  label: string;
  predicted: string | null;
  confidence: number | null;
}

export type Confusion = Record<string, Record<string, number>>;

/** Rows are labels, columns predictions (plus "sem_resposta"). */
export function confusion(pairs: readonly ChoicePair[], classes: readonly string[]): Confusion {
  const columns = [...classes, NO_ANSWER];
  const matrix: Confusion = Object.fromEntries(
    classes.map((row) => [row, Object.fromEntries(columns.map((column) => [column, 0]))]),
  );
  for (const { label, predicted } of pairs) {
    const row = matrix[label];
    const column = predicted ?? NO_ANSWER;
    if (row) row[column] = (row[column] ?? 0) + 1;
  }
  return matrix;
}

export const accuracy = (pairs: readonly ChoicePair[]): number =>
  pairs.length ? pairs.filter((pair) => pair.predicted === pair.label).length / pairs.length : 0;

/** Mean F1 over the classes that appear in the labels (each class weighs the same). */
export function macroF1(pairs: readonly ChoicePair[]): number {
  const classes = [...new Set(pairs.map((pair) => pair.label))];
  const f1s = classes.map((name) => {
    const tp = pairs.filter((p) => p.label === name && p.predicted === name).length;
    const fp = pairs.filter((p) => p.label !== name && p.predicted === name).length;
    const fn = pairs.filter((p) => p.label === name && p.predicted !== name).length;
    return tp ? (F1_WEIGHT * tp) / (F1_WEIGHT * tp + fp + fn) : 0;
  });
  return f1s.length ? f1s.reduce((sum, value) => sum + value, 0) / f1s.length : 0;
}

export interface Forecast {
  /** Probability (yes/no) or confidence in the chosen option; null: unanswered. */
  p: number | null;
  /** The label was yes, or the chosen option was right. */
  outcome: boolean;
}

/** Brier score; an unanswered forecast counts as 0.5 (no information). */
export function brier(forecasts: readonly Forecast[]): number {
  if (!forecasts.length) return 0;
  const total = forecasts.reduce(
    (sum, { p, outcome }) => sum + ((p ?? NO_INFORMATION) - Number(outcome)) ** SQUARE,
    0,
  );
  return total / forecasts.length;
}

export interface Bin {
  from: number;
  to: number;
  count: number;
  meanP: number;
  rate: number;
}

/** Five equal-width bins of the answered forecasts, and the expected calibration error. */
export function calibration(forecasts: readonly Forecast[]): { bins: Bin[]; ece: number } {
  const answered = forecasts.filter((f): f is { p: number; outcome: boolean } => f.p !== null);
  const bins = Array.from({ length: BINS }, (_, index) => {
    const from = index / BINS;
    const to = (index + 1) / BINS;
    const inside = answered.filter((f) => f.p >= from && (f.p < to || (to === 1 && f.p === 1)));
    const mean = (values: number[]) =>
      values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
    return {
      from,
      to,
      count: inside.length,
      meanP: mean(inside.map((f) => f.p)),
      rate: mean(inside.map((f) => Number(f.outcome))),
    };
  });
  const ece = answered.length
    ? bins.reduce(
        (sum, bin) => sum + (bin.count / answered.length) * Math.abs(bin.meanP - bin.rate),
        0,
      )
    : 0;
  return { bins, ece };
}

export const percent = (value: number): string => `${String(Math.round(value * PERCENT))}%`;
