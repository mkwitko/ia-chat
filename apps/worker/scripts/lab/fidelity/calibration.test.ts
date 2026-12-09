import { JudgeScope } from '@app/ai/lab';
import { describe, expect, it } from 'vitest';
import { LabelVerdict, Split, type GoldItem } from '../gold-set.ts';
import { HOLDOUT_GATE_LABELS, rubricValidated, savedAgreement } from './calibration.ts';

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
    });
    expect(rows).toContainEqual({
      split: Split.holdout,
      judged: 1,
      agreed: 1,
      borderline: 0,
      owner: 0,
    });
  });
});

describe('rubricValidated (H-136)', () => {
  it('needs 30 owner labels in the holdout and 90% agreement', () => {
    const agreeing = Array.from({ length: HOLDOUT_GATE_LABELS }, () =>
      item(Split.holdout, LabelVerdict.pass, []),
    );
    expect(rubricValidated(agreeing)).toBe(true);
    expect(rubricValidated(agreeing.slice(1))).toBe(false);
    const split = agreeing.map((one, n) =>
      n < 4 ? { ...one, judges: { lab_judge: ['x'] } } : one,
    );
    expect(rubricValidated(split)).toBe(false);
  });
});
