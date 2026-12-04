import { describe, expect, it } from 'vitest';
import { metamorphicMismatches } from './behavior-audit.ts';
import { behaviorJob } from './plan.ts';
import { findScript } from './seed-behavior.ts';
import { BOOK, enabled, JUDGE, OFFER, replayJob, text } from './tape-fixtures.ts';

// Behavioral collection through the real turn, no network: a scripted patient picks the offered
// slot from the database, the private goal is checked there, and a metamorphic pair (two
// equivalent wordings) ends in the same outcome.

/** Two conversations in one test: more than the local 5 s default under a parallel run. */
const TWO_CONVERSATIONS_MS = 20_000;

const TAPE = {
  model: [...OFFER, BOOK, text('Prontinho, ficou agendado.')],
  jev: [],
  patient: [],
  judge: JUDGE,
};

describe.skipIf(!enabled)('behavioral collection (no network)', () => {
  it(
    'meets the private goal and both wordings of the pair end the same',
    async () => {
      const records = [];
      for (const id of ['par-manha-a', 'par-manha-b']) {
        const record = await replayJob(behaviorJob(findScript(id)), TAPE, 2);
        expect(record.findings).toEqual([]);
        expect(record.outcome).toBe('avaliacao|2|morning');
        expect(record.lines[2]?.text).toMatch(/terça 11h\b/);
        records.push(record);
      }
      expect(metamorphicMismatches(records)).toEqual([]);
    },
    TWO_CONVERSATIONS_MS,
  );
});
