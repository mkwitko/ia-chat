import { JudgeScope, Speaker } from '@app/ai/lab';
import { describe, expect, it } from 'vitest';
import { Split, type GoldItem } from '../gold-set.ts';
import { RunSource, type FidelityRecord } from '../record.ts';
import { fakeRecord } from './fake-records.ts';
import { Grader, Metric } from './grade.ts';
import { fidelityItems, ITEM_PREFIX, type FidelityPick } from './holdout-items.ts';
import type { Transcript } from './transcript.ts';

// H-199: holdout items from fidelity records and their sidecar.

const MODEL = 'prod/model';
const record = (spec: string, passed: boolean, model = MODEL) => {
  const [scenario = '', category = ''] = spec.split('/');
  const judge = { metric: Metric.quality, grader: Grader.judge, turn: null, passed };
  const base = fakeRecord({ scenario, category, passed, model, grades: [judge] });
  return { ...base, id: `${scenario}#live#${model}#1` } satisfies FidelityRecord;
};
const transcript = (r: FidelityRecord): Transcript => ({
  id: r.id,
  scenario: r.scenario,
  tenantId: 't',
  input: {
    facts: 'fatos',
    lines: [{ speaker: Speaker.patient, text: `oi ${r.scenario}` }],
    scope: JudgeScope.conversation,
  },
  turns: [],
});
const pick = (records: FidelityRecord[], over: Partial<FidelityPick> = {}): FidelityPick => ({
  records,
  transcripts: records.map(transcript),
  existing: [],
  count: 4,
  sources: [],
  live: RunSource.live,
  ...over,
});

describe('fidelityItems', () => {
  const records = [
    record('a1/A', true),
    record('a2/A', true),
    record('b1/B', false),
    record('b2/B', false),
    record('c1/C', true),
    record('d1/D', false),
  ];

  it('picks half failed, half passed, spread over the categories, with the judge tags', () => {
    const items = fidelityItems(pick(records));
    expect(items.filter((item) => item.product)).toHaveLength(2);
    expect(items.map((item) => item.id)).toEqual(
      ['b1', 'a1', 'd1', 'c1'].map((s) => `${ITEM_PREFIX}${s}#live#${MODEL}#1`),
    );
    expect(items.every((item) => item.split === Split.holdout)).toBe(true);
    expect(items[0]?.judges).toMatchObject({ lab_judge: [Metric.quality] });
    expect(items[1]?.judges).toMatchObject({ lab_judge: [] });
  });

  it('skips items already in a set, other models, no transcript and unjudged records', () => {
    const taken = record('b1/B', false);
    const existing: GoldItem[] = [
      { id: `${ITEM_PREFIX}b1#live#${MODEL}#1`, input: transcript(taken).input },
    ];
    const unjudged = { ...record('u1/U', true), grades: [] };
    const other = record('o1/O', true, 'free/gemini');
    const bare = record('n1/N', true);
    const items = fidelityItems(
      pick([...records, unjudged, other, bare], {
        existing,
        model: MODEL,
        count: 20,
        transcripts: [...records, unjudged, other].map(transcript),
      }),
    );
    const scenarios = items.map((item) => item.id.split('#')[0]?.replace(ITEM_PREFIX, ''));
    expect(scenarios).not.toContain('b1');
    expect(scenarios).not.toContain('o1');
    expect(scenarios).not.toContain('n1');
    expect(scenarios).not.toContain('u1');
    expect(scenarios).toHaveLength(5);
  });
});
