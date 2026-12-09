import { JudgeScope, Speaker } from '@app/ai/lab';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readGold, Split, type GoldItem } from './gold-set.ts';
import { guardedSources, HOLDOUT_SUM_FILE, holdoutChecksum, leakedSnippets } from './holdout.ts';

// H-137 (FID-01): the holdout is frozen by a versioned checksum (ids and judge inputs; the
// owner's labels may still be added) and no stretch of it may reach the prompt, the judge's
// examples or the owner criteria.

const LONG_LINE = 'queria saber se ainda tem horario na quinta de manha cedo antes do trabalho';
const holdoutItem = (text: string): GoldItem => ({
  id: 'h1',
  split: Split.holdout,
  input: {
    facts: 'fatos',
    lines: [
      { speaker: Speaker.patient, text },
      {
        speaker: Speaker.tool,
        text: 'consultar_horarios → {"ok":true} resultado da ferramenta aqui',
      },
    ],
    scope: JudgeScope.conversation,
  },
});

describe('holdout guard', () => {
  it('the committed holdout matches its versioned checksum', () => {
    const expected = readFileSync(HOLDOUT_SUM_FILE, 'utf8').trim();
    expect(holdoutChecksum(readGold({ split: Split.holdout }))).toBe(expected);
  });

  it('a changed conversation or a moved item breaks the checksum; an owner label does not', () => {
    const base = holdoutChecksum([holdoutItem(LONG_LINE)]);
    expect(holdoutChecksum([holdoutItem(`${LONG_LINE}!`)])).not.toBe(base);
    expect(holdoutChecksum([])).not.toBe(base);
    const labelled = { ...holdoutItem(LONG_LINE), owner: { verdict: 'pass' as const } };
    expect(holdoutChecksum([labelled])).toBe(base);
  });

  it('finds a holdout stretch repeated in a judge example, ignoring case and punctuation', () => {
    const examples = JSON.stringify([
      { lines: [{ text: `Paciente: "Queria saber, se ainda tem horario na quinta de manha!"` }] },
    ]);
    expect(leakedSnippets([holdoutItem(LONG_LINE)], [examples])).toContain(
      'queria saber se ainda tem horario na quinta',
    );
    expect(leakedSnippets([holdoutItem(LONG_LINE)], ['nada a ver'])).toEqual([]);
  });

  it("a stretch of the item's own facts quoted back is configuration, not a leak", () => {
    const quoted = { ...holdoutItem(LONG_LINE) };
    quoted.input = { ...quoted.input, facts: `Roteiro: ${LONG_LINE}.` };
    expect(leakedSnippets([quoted], [LONG_LINE])).toEqual([]);
  });

  it('tool lines and short lines are not compared', () => {
    const source = 'consultar_horarios ok true resultado da ferramenta aqui; oi tudo bem';
    expect(leakedSnippets([holdoutItem('oi tudo bem')], [source])).toEqual([]);
  });

  it('no stretch of the committed holdout is in the prompt, the judge examples or the criteria', () => {
    const sources = guardedSources();
    expect(sources.length).toBeGreaterThanOrEqual(3);
    expect(leakedSnippets(readGold({ split: Split.holdout }), sources)).toEqual([]);
  });
});
