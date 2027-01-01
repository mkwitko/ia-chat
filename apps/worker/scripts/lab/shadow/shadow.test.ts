import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Answer, Scored } from './answers.ts';
import { readSplit, Split, type Labeled } from './labels.ts';
import { accuracy, brier, calibration, confusion, macroF1, NO_ANSWER } from './metrics.ts';
import { tuneThresholds, TuningSplitError } from './tune.ts';

// H-85 Jev shadow: the labeled sets, the metrics, and the protected split.

const LAB_DIR = new URL('../', import.meta.url);
/** The only source files allowed to name the protected split: its definition and the final report. */
// H-96: gold.ts is the gold set's own final measurement (its holdout half, not Jev's).
const HOLDOUT_ALLOWED = new Set([
  'shadow/labels.ts',
  'shadow/run-shadow.ts',
  'gold.ts',
  'gold-set.ts',
  // H-137: the gold set's holdout guard (checksum and no-leak check).
  'holdout.ts',
  // H-137: the page where the owner labels the gold set's holdout (never the sheet).
  'gold-page.ts',
  // Owner, 09/12/2026: grows the holdout from recorded conversations (never tunes on it).
  'gold-extend.ts',
  // H-136, H-147 (FID-05): the fidelity command's aggregate agreement per set and rubric check.
  'fidelity/calibration.ts',
  // H-199: builds new holdout items from a fidelity run (aggregate; never tunes on them).
  'fidelity/holdout-items.ts',
  // H-270: its own cases and its own held-out half, unrelated to Jev's split above.
  'looks-personal.ts',
  'personal-cases.ts',
  // H-307: the same, for the question asked when the professional's pause ends.
  'awaits-answer.ts',
  'awaits-cases.ts',
]);
const PROTECTED = /holdout/i;
const SKIPPED_DIRS = new Set(['fixtures', 'data', 'labels']);

function sources(dir: URL, prefix = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory())
      return SKIPPED_DIRS.has(entry.name)
        ? []
        : sources(new URL(`${entry.name}/`, dir), `${prefix}${entry.name}/`);
    const isSource = entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts');
    return isSource ? [`${prefix}${entry.name}`] : [];
  });
}

function firstDev(): Labeled {
  const [first] = readSplit(Split.dev);
  if (!first) throw new Error('dev split is empty');
  return first;
}

const answer = (id: string, split: Answer['split'], human: number): Answer => ({
  id,
  split,
  intencao: null,
  ato: null,
  pede_humano: human,
  pede_orientacao_clinica: null,
  inputTokens: 0,
});

describe('protected split', () => {
  it('is named by no lab source file but its definition and the final report', () => {
    const offenders = sources(LAB_DIR).filter(
      (path) =>
        !HOLDOUT_ALLOWED.has(path) && PROTECTED.test(readFileSync(new URL(path, LAB_DIR), 'utf8')),
    );
    expect(offenders).toEqual([]);
  });

  it('refuses to tune on anything but dev', () => {
    const label = firstDev();
    const leaked: Scored[] = [{ label, answer: answer(label.id, Split.holdout, 0.9) }];
    expect(() => tuneThresholds(leaked)).toThrow(TuningSplitError);
  });

  it('keeps the splits apart, every class present in dev', () => {
    const dev = readSplit(Split.dev);
    const held = readSplit(Split.holdout);
    const ids = new Set(dev.map((item) => item.id));
    expect(held.some((item) => ids.has(item.id))).toBe(false);
    const texts = new Set(dev.map((item) => item.mensagem));
    expect(held.some((item) => texts.has(item.mensagem))).toBe(false);
    expect(new Set(dev.map((item) => item.ato)).size).toBe(5);
  });
});

describe('metrics', () => {
  const pairs = [
    { label: 'a', predicted: 'a', confidence: 0.9 },
    { label: 'a', predicted: 'b', confidence: 0.6 },
    { label: 'b', predicted: 'b', confidence: 0.8 },
    { label: 'b', predicted: null, confidence: null },
  ];

  it('scores accuracy, macro-F1 and the confusion matrix with unanswered apart', () => {
    expect(accuracy(pairs)).toBe(0.5);
    expect(macroF1(pairs)).toBeCloseTo((2 / 3 + 1 / 2) / 2);
    expect(confusion(pairs, ['a', 'b'])).toEqual({
      a: { a: 1, b: 1, [NO_ANSWER]: 0 },
      b: { a: 0, b: 1, [NO_ANSWER]: 1 },
    });
  });

  it('computes Brier and the calibration error', () => {
    expect(
      brier([
        { p: 1, outcome: true },
        { p: 0, outcome: true },
      ]),
    ).toBe(0.5);
    expect(brier([{ p: null, outcome: false }])).toBe(0.25);
    const { ece, bins } = calibration([
      { p: 0.9, outcome: true },
      { p: 0.9, outcome: false },
    ]);
    expect(bins.at(-1)?.count).toBe(2);
    expect(ece).toBeCloseTo(0.4);
  });

  it('tunes the threshold with the best F1 on dev', () => {
    const [yes, no] = [{ pede_humano: true }, { pede_humano: false }];
    const base = firstDev();
    const dev: Scored[] = [
      { label: { ...base, ...yes }, answer: answer('1', Split.dev, 0.35) },
      { label: { ...base, ...no }, answer: answer('2', Split.dev, 0.2) },
    ];
    expect(tuneThresholds(dev).pede_humano).toBeCloseTo(0.25);
  });
});
