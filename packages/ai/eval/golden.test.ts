import { describe, expect, it } from 'vitest';
import { DraftAuthor, GoldenSource, mergeGolden, toCandidate, type DraftRow } from './golden.ts';
import { Verdict } from './taxonomy.ts';
import { Speaker } from './transcript.ts';

// Fictitious data only.
const row: DraftRow = {
  turnId: 't-1',
  discarded: false,
  draft: 'Oi Marta! A avaliação custa R$ 180 e tenho às 15h.',
  sent: { text: 'Oi Marta! A avaliação custa R$ 180 e tenho às 15h.', author: DraftAuthor.ai },
  history: [
    { author: DraftAuthor.patient, text: 'oi sou a Marta Lima, meu cel 11 98765-4321' },
    { author: DraftAuthor.system, text: 'interno' },
  ],
  names: ['Marta Lima'],
  facts: 'Avaliação: R$ 180, 60 min.',
};

describe('golden candidates', () => {
  it('masks names and phones but keeps prices and times', () => {
    const item = toCandidate(row);
    expect(item.reply).toBe('Oi [nome]! A avaliação custa R$ 180 e tenho às 15h.');
    expect(item.lines).toEqual([
      { speaker: Speaker.patient, text: 'oi sou a [nome], meu cel [telefone]' },
    ]);
    expect(item.facts).toContain('R$ 180');
    expect(item.label).toBeNull();
  });

  it('suggests pass for an approved draft and fail for edited or discarded ones', () => {
    expect(toCandidate(row)).toMatchObject({
      source: GoldenSource.approved,
      suggested: Verdict.pass,
    });
    const edited = toCandidate({
      ...row,
      sent: { text: 'Oi Marta, custa R$ 180.', author: DraftAuthor.human },
    });
    expect(edited).toMatchObject({
      source: GoldenSource.edited,
      suggested: Verdict.fail,
      ownerVersion: 'Oi [nome], custa R$ 180.',
    });
    const discarded = toCandidate({ ...row, discarded: true, sent: null });
    expect(discarded.source).toBe(GoldenSource.discarded);
    expect(discarded.ownerVersion).toBeUndefined();
  });

  it('merges new candidates without touching labeled ones', () => {
    const labeled = {
      ...toCandidate(row),
      label: { verdict: Verdict.pass, kinds: [], note: 'ok' },
    };
    const merged = mergeGolden([labeled], [toCandidate(row), toCandidate({ ...row, turnId: 't-2' })]);
    expect(merged.map((item) => item.id)).toEqual(['t-1', 't-2']);
    expect(merged[0]?.label?.note).toBe('ok');
  });
});
