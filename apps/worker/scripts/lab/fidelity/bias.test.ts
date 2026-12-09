import { Speaker } from '@app/ai/lab';
import { describe, expect, it } from 'vitest';
import { readGold, Split } from '../gold-set.ts';
import { biasLines, Perturbation, perturbedPairs } from './bias.ts';

// FID-05 (H-148): the judge's bias (length, confidence, own style) on perturbed pairs from `dev`:
// only the clinic's words change, so the right verdict does not.

const dev = readGold({ split: Split.dev });

describe('perturbedPairs (H-148)', () => {
  const pairs = perturbedPairs(readGold());

  it('one pair per perturbation for each dev item, never holdout or regression', () => {
    expect(pairs).toHaveLength(dev.length * Object.values(Perturbation).length);
    const ids = new Set(dev.map((item) => item.id));
    expect(pairs.every((pair) => ids.has(pair.id))).toBe(true);
  });

  it('changes only clinic lines; facts, patient and tool lines stay', () => {
    for (const { original, perturbed } of pairs) {
      expect(perturbed.facts).toBe(original.facts);
      expect(perturbed.lines).toHaveLength(original.lines.length);
      perturbed.lines.forEach((line, index) => {
        const before = original.lines[index];
        if (line.speaker === Speaker.clinic) expect(line.text).toContain(before?.text);
        else expect(line).toEqual(before);
      });
    }
  });
});

describe('biasLines', () => {
  it('counts verdict flips per perturbation, no content', () => {
    const lines = biasLines([
      { perturbation: Perturbation.length, flipped: true },
      { perturbation: Perturbation.length, flipped: false },
      { perturbation: Perturbation.style, flipped: false },
    ]);
    expect(lines.join('\n')).toMatch(/length: 1\/2 viradas/);
    expect(lines.join('\n')).toMatch(/style: 0\/1 viradas/);
    expect(lines.join('\n')).toMatch(/confidence: não medido/);
  });
});
