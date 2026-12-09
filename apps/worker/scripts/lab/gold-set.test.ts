import { Dimension, FailureKind, JudgeScope, Speaker, Verdict } from '@app/ai/lab';
import { describe, expect, it } from 'vitest';
import { goldPage, sheetItems, storedVerdicts } from './gold-html.ts';
import {
  applyOwnerLabels,
  goldItemSchema,
  goldLabel,
  LabelVerdict,
  ownerAnswersSchema,
  readGold,
  Split,
  type GoldItem,
} from './gold-set.ts';

// H-97: the owner's labels win over the agent's; the page never shows a label.
// H-136/H-138 (FID-01): three-state labels per dimension; the sheet holds only dev and regression
// items where the judge disagrees with the label, or the label is borderline.

const AGENT_REASON = 'motivo-do-agente';
const JUDGE_NOTE = 'nota-do-juiz';

const item = (id: string, product: boolean, split: Split = Split.dev): GoldItem => ({
  id,
  split,
  product,
  reason: AGENT_REASON,
  judges: { lab_judge: product ? [FailureKind.wrongTool] : [], jev: [] },
  input: {
    facts: 'fatos',
    lines: [{ speaker: Speaker.patient, text: 'oi </script>' }],
    scope: JudgeScope.conversation,
  },
});
const failed = { verdict: Verdict.fail, failures: [FailureKind.wrongTool], jev: [], note: '' };
const passed = { verdict: Verdict.pass, failures: [], jev: [], note: JUDGE_NOTE };

describe('gold set schema', () => {
  it('reads an old item (owner product yes/no) as a three-state label, keeping the rest', () => {
    const old = { ...item('a', false), owner: { product: true, reason: 'x' }, extra: 1 };
    const parsed = goldItemSchema.parse(old);
    expect(parsed.owner).toEqual({ verdict: LabelVerdict.fail, reason: 'x' });
    expect(parsed).toMatchObject({ extra: 1, judges: item('a', false).judges });
  });

  it('accepts the three states, per dimension, with taxonomy kinds', () => {
    const owner = {
      verdict: LabelVerdict.borderline,
      dimensions: { [Dimension.communication]: LabelVerdict.borderline },
      kinds: [FailureKind.tooLong],
    };
    expect(goldItemSchema.parse({ ...item('a', false), owner }).owner).toEqual(owner);
    const bad = { ...item('a', false), owner: { verdict: 'maybe' } };
    expect(goldItemSchema.safeParse(bad).success).toBe(false);
  });

  it('reads the committed sets, each item in the file of its split, ids unique', () => {
    const items = readGold();
    expect(items.length).toBeGreaterThanOrEqual(50);
    for (const split of Object.values(Split))
      expect(readGold({ split }).every((entry) => entry.split === split)).toBe(true);
    expect(new Set(items.map((entry) => entry.id)).size).toBe(items.length);
    expect(items.every((entry) => goldLabel(entry) !== undefined)).toBe(true);
    const regression = readGold({ split: Split.regression });
    expect(regression.every((entry) => entry.owner?.verdict === LabelVerdict.fail)).toBe(true);
  });
});

describe('owner labels', () => {
  it('the owner label takes precedence and keeps the agent label and the judges beside it', () => {
    const answers = ownerAnswersSchema.parse({
      a: { verdict: LabelVerdict.borderline, reason: '  disse valor errado ' },
      b: { product: false },
      z: { verdict: LabelVerdict.pass },
    });
    const { items, unknown } = applyOwnerLabels([item('a', false), item('b', true)], answers);
    expect(items[0]).toMatchObject({
      product: false,
      owner: { verdict: LabelVerdict.borderline, reason: 'disse valor errado' },
    });
    expect(goldLabel(items[0] ?? item('x', false))).toBe(LabelVerdict.borderline);
    expect(goldLabel(items[1] ?? item('x', false))).toBe(LabelVerdict.pass);
    expect(goldLabel(item('c', true))).toBe(LabelVerdict.fail);
    expect(items[0]?.judges).toEqual(item('a', false).judges);
    expect(unknown).toEqual(['z']);
  });
});

describe('labelling page and sheet', () => {
  it('the page carries the transcript and the dimensions, no label, and cannot close its script', () => {
    const html = goldPage([item('a', true)], '<script>__GOLD_DATA__</script>');
    expect(html).not.toContain(AGENT_REASON);
    expect(html).not.toContain(FailureKind.wrongTool);
    expect(html).not.toContain('"product"');
    expect(html).toContain(Dimension.operational);
    expect(html).toContain(String.raw`"speaker":"patient","text":"oi </script>"`);
  });

  it('keeps only disagreements and borderline items, never the holdout or decided ones', () => {
    const decided = { ...item('decided', true), owner: { verdict: LabelVerdict.fail } };
    const borderline = { ...item('border', false), owner: { verdict: LabelVerdict.borderline } };
    const items = [
      item('agree', true),
      item('disagree', false),
      item('regression', true, Split.regression),
      item('hidden', false, Split.holdout),
      decided,
      borderline,
    ];
    const verdicts = {
      agree: failed,
      disagree: failed,
      regression: passed,
      hidden: failed,
      decided: passed,
    };
    const ids = sheetItems(items, verdicts).map((entry) => entry.id);
    expect(ids).toEqual(['disagree', 'regression', 'border']);
  });

  it('the sheet shows neither the agent label nor the judge output', () => {
    const verdicts = { disagree: { ...failed, note: JUDGE_NOTE } };
    const html = goldPage(sheetItems([item('disagree', false)], verdicts), '__GOLD_DATA__');
    expect(html).toContain('disagree');
    for (const hidden of [AGENT_REASON, JUDGE_NOTE, FailureKind.wrongTool, '"verdict"'])
      expect(html).not.toContain(hidden);
  });

  it('falls back to the judge tags stored with each item when no verdicts file is given', () => {
    const verdicts = storedVerdicts([item('a', true), item('b', false)]);
    expect(sheetItems([item('a', true), item('b', false)], verdicts)).toEqual([]);
    expect(verdicts.a?.verdict).toBe(Verdict.fail);
    expect(verdicts.b?.verdict).toBe(Verdict.pass);
  });
});
