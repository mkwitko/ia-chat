import { JudgeScope } from '@app/ai/lab';
import { describe, expect, it } from 'vitest';
import { LabelVerdict, Split, type GoldItem } from '../gold-set.ts';
import {
  HOLDOUT_GATE_FAILS,
  HOLDOUT_GATE_LABELS,
  rubricValidated,
  savedAgreement,
} from './calibration.ts';

// FID-05 (H-136, H-147): the agreement of the verdicts already recorded, at zero cost, and
// whether the rubric counts as validated (≥ 30 owner labels in the holdout, ≥ 90% agreement).

const INPUT = { facts: '', lines: [], scope: JudgeScope.conversation };
const item = (split: Split, owner: LabelVerdict | null, tags: string[]): GoldItem => ({
  id: `${split}-${tags.join()}-${owner ?? ''}`,
  split,
  product: false,
  input: INPUT,
  judges: { lab_judge: tags },
  ...(owner && { owner: { verdict: owner } }),
});

describe('savedAgreement', () => {
  it('compares the saved judge tags with the label; borderline apart', () => {
    const rows = savedAgreement([
      item(Split.dev, LabelVerdict.fail, ['repeated']),
      item(Split.dev, LabelVerdict.pass, ['repeated']),
      item(Split.dev, LabelVerdict.borderline, []),
      item(Split.holdout, null, []),
    ]);
    expect(rows).toContainEqual({
      split: Split.dev,
      judged: 2,
      agreed: 1,
      borderline: 1,
      owner: 2,
      fails: 1,
      caught: 1,
    });
    expect(rows).toContainEqual({
      split: Split.holdout,
      judged: 1,
      agreed: 1,
      borderline: 0,
      owner: 0,
      fails: 0,
      caught: 0,
    });
  });
});

describe('rubricValidated (H-136)', () => {
  const labels = (count: number, verdict: LabelVerdict, tags: string[]) =>
    Array.from({ length: count }, () => item(Split.holdout, verdict, tags));
  const { pass, fail } = LabelVerdict;
  const passes = HOLDOUT_GATE_LABELS - HOLDOUT_GATE_FAILS;

  it('needs 30 owner labels in the holdout, 10 of them failures', () => {
    const good = [...labels(passes, pass, []), ...labels(HOLDOUT_GATE_FAILS, fail, ['x'])];
    expect(rubricValidated(good)).toBe(true);
    expect(rubricValidated(good.slice(1))).toBe(false);
    expect(rubricValidated(labels(HOLDOUT_GATE_LABELS, pass, []))).toBe(false);
  });

  it('a judge that approves everything, or refuses everything, never passes (H-260)', () => {
    const many = 100;
    const lenient = [...labels(many, pass, []), ...labels(HOLDOUT_GATE_FAILS, fail, [])];
    expect(rubricValidated(lenient)).toBe(false);
    const harsh = [...labels(HOLDOUT_GATE_FAILS, pass, ['x']), ...labels(many, fail, ['x'])];
    expect(rubricValidated(harsh)).toBe(false);
  });
});
