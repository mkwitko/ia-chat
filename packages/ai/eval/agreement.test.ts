import { describe, expect, it } from 'vitest';
import { agreement, cohenKappa, kindScores, verdictAccuracy, type Pair } from './agreement.ts';
import { FailureKind, Verdict, type FailureKind as Kind } from './taxonomy.ts';

const pass = { verdict: Verdict.pass, kinds: [] as Kind[] };
const fail = (...kinds: Kind[]) => ({ verdict: Verdict.fail, kinds });
const pair = (id: string, human: Pair['human'], judge: Pair['human']): Pair => ({
  id,
  human,
  judge: { ...judge, note: '' },
});

describe('judge agreement', () => {
  it('scores accuracy and kappa on the verdict', () => {
    // 2x2: both pass 2, both fail 1, human fail/judge pass 1 → po 0.75, pe 0.5, kappa 0.5
    const pairs = [
      pair('a', pass, pass),
      pair('b', pass, pass),
      pair('c', fail(FailureKind.tooLong), fail(FailureKind.tooLong)),
      pair('d', fail(FailureKind.inventedFact), pass),
    ];
    expect(verdictAccuracy(pairs)).toBe(0.75);
    expect(cohenKappa(pairs)).toBeCloseTo(0.5);
  });

  it('gives kappa 1 for full agreement with one class and 0 for chance level', () => {
    expect(cohenKappa([pair('a', pass, pass), pair('b', pass, pass)])).toBe(1);
    expect(cohenKappa([pair('a', pass, fail()), pair('b', fail(), pass)])).toBeLessThan(0);
    expect(cohenKappa([])).toBe(0);
  });

  it('scores precision and recall per failure kind', () => {
    const pairs = [
      pair('a', fail(FailureKind.clinicalAdvice), fail(FailureKind.clinicalAdvice)),
      pair('b', fail(FailureKind.clinicalAdvice), fail(FailureKind.toneOff)),
      pair('c', pass, fail(FailureKind.clinicalAdvice)),
    ];
    const byKind = new Map(kindScores(pairs).map((score) => [score.kind, score]));
    expect(byKind.get(FailureKind.clinicalAdvice)).toEqual({
      kind: FailureKind.clinicalAdvice,
      support: 2,
      precision: 0.5,
      recall: 0.5,
    });
    expect(byKind.get(FailureKind.toneOff)?.recall).toBeNull();
    expect(byKind.get(FailureKind.toneOff)?.precision).toBe(0);
    expect(byKind.get(FailureKind.privacyLeak)?.precision).toBeNull();
  });

  it('lists verdict and reason disagreements', () => {
    const report = agreement([
      pair('same', fail(FailureKind.tooLong), fail(FailureKind.tooLong)),
      pair('reason', fail(FailureKind.tooLong), fail(FailureKind.askedTooMuch)),
      pair('verdict', pass, fail(FailureKind.tooLong)),
    ]);
    expect(report.disagreements.map((item) => item.id)).toEqual(['reason', 'verdict']);
    expect(report.cases).toBe(3);
  });
});
