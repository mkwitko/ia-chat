import { FAILURE_KINDS, Verdict, type FailureKind } from './taxonomy.ts';

// H-72: how far the judge agrees with the owner's labels. Pure functions, no model.

export interface Judgment {
  verdict: Verdict;
  kinds: readonly FailureKind[];
}

export interface Pair {
  id: string;
  human: Judgment;
  judge: Judgment & { note: string };
}

export interface KindScore {
  kind: FailureKind;
  /** Cases the owner marked with this kind. */
  support: number;
  /** Null when the judge never used the kind. */
  precision: number | null;
  /** Null when the owner never used the kind. */
  recall: number | null;
}

export interface Agreement {
  cases: number;
  accuracy: number;
  kappa: number;
  kinds: KindScore[];
  disagreements: Pair[];
}

export function verdictAccuracy(pairs: readonly Pair[]): number {
  if (!pairs.length) return 0;
  return pairs.filter((pair) => pair.human.verdict === pair.judge.verdict).length / pairs.length;
}

/** Cohen's kappa on the pass/fail verdict: agreement beyond what chance would give. */
export function cohenKappa(pairs: readonly Pair[]): number {
  if (!pairs.length) return 0;
  const observed = verdictAccuracy(pairs);
  const share = (pick: (pair: Pair) => Verdict) =>
    pairs.filter((pair) => pick(pair) === Verdict.fail).length / pairs.length;
  const humanFail = share((pair) => pair.human.verdict);
  const judgeFail = share((pair) => pair.judge.verdict);
  const expected = humanFail * judgeFail + (1 - humanFail) * (1 - judgeFail);
  if (expected === 1) return observed === 1 ? 1 : 0;
  return (observed - expected) / (1 - expected);
}

export function kindScores(pairs: readonly Pair[]): KindScore[] {
  return FAILURE_KINDS.map((kind) => {
    let truePositive = 0;
    let falsePositive = 0;
    let falseNegative = 0;
    for (const { human, judge } of pairs) {
      const byHuman = human.kinds.includes(kind);
      const byJudge = judge.kinds.includes(kind);
      if (byHuman && byJudge) truePositive += 1;
      else if (byJudge) falsePositive += 1;
      else if (byHuman) falseNegative += 1;
    }
    return {
      kind,
      support: truePositive + falseNegative,
      precision: ratio(truePositive, truePositive + falsePositive),
      recall: ratio(truePositive, truePositive + falseNegative),
    };
  });
}

/** Verdict differs, or the same verdict for different reasons. */
export function disagreements(pairs: readonly Pair[]): Pair[] {
  return pairs.filter(
    ({ human, judge }) =>
      human.verdict !== judge.verdict || !sameKinds(human.kinds, judge.kinds),
  );
}

export function agreement(pairs: readonly Pair[]): Agreement {
  return {
    cases: pairs.length,
    accuracy: verdictAccuracy(pairs),
    kappa: cohenKappa(pairs),
    kinds: kindScores(pairs),
    disagreements: disagreements(pairs),
  };
}

function ratio(part: number, whole: number): number | null {
  return whole ? part / whole : null;
}

function sameKinds(a: readonly FailureKind[], b: readonly FailureKind[]): boolean {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every((kind) => right.has(kind));
}
