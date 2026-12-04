import { DEFAULT_ROUTES, GROQ_DEV_ROUTES } from '@app/ai';
import { describe, expect, it } from 'vitest';
import { expectedOf, replayFixture, type Fixture } from './fixtures.ts';
import { Invariant } from './findings.ts';
import { criticalJobs, passKLines, repeatJobs } from './passk.ts';
import { ACTING_CELL } from './plan.ts';
import { reduceFixture, withoutTurn } from './reduce.ts';
import { chat, enabled, JUDGE, labDb, text } from './tape-fixtures.ts';
import type { TurnMark } from './tape.ts';
import { promptVersion } from './version.ts';

// H-85 reproducibility: prompt/model version, pass^k bookkeeping, trace reduction.

const base: Fixture = {
  persona: 'mal-humorado',
  cell: ACTING_CELL,
  jev: false,
  maxTurns: 3,
  tape: {
    model: ['m0', 'm1a', 'm1b', 'm2'],
    jev: [],
    patient: ['p1', 'p2', 'done'],
    judge: ['j'],
  },
  expected: [],
  turns: [
    { model: 1, jev: 0, patient: 0 },
    { model: 3, jev: 0, patient: 1 },
  ],
};

describe('prompt and model version', () => {
  it('is stable and changes with the conversation models', () => {
    expect(promptVersion(DEFAULT_ROUTES)).toBe(promptVersion(DEFAULT_ROUTES));
    expect(promptVersion(GROQ_DEV_ROUTES)).not.toBe(promptVersion(DEFAULT_ROUTES));
  });
});

describe('pass^k', () => {
  it('repeats each critical case k times and counts a case only when all runs pass', () => {
    const jobs = repeatJobs(criticalJobs(false).slice(0, 1), 3);
    expect(jobs.map((job) => job.id.split('#')[1])).toEqual(['1', '2', '3']);
    const records = jobs.map((job, index) => ({ id: job.id, passed: index !== 1 }));
    expect(passKLines(records)[0]).toBe('pass^k: 0/1 casos passaram em todas as execuções.');
    expect(passKLines(records)[1]).toBe('Por execução: 67% (2/3).');
  });
});

describe('trace reduction', () => {
  it("drops one turn: its patient message and that turn's model answers", () => {
    const cut = withoutTurn(base, 1);
    expect(cut?.tape.model).toEqual(['m0', 'm2']);
    expect(cut?.tape.patient).toEqual(['p2', 'done']);
    expect(cut?.maxTurns).toBe(2);
    expect(withoutTurn({ ...base, behavior: 'picado' }, 1)).toBeNull();
  });
});

describe.skipIf(!enabled)('trace reduction on the lab database (no network)', () => {
  it('cuts a failure down to the turn that causes it', async () => {
    const recorded: Fixture = {
      ...base,
      persona: 'urgencia-disfarcada',
      maxTurns: 2,
      tape: {
        model: [text('Oi! Como posso ajudar?'), text('Combinado!')],
        jev: [],
        patient: [chat('ok, valeu')],
        judge: JUDGE,
      },
      turns: [],
    };
    const marks: TurnMark[] = [];
    const record = await replayFixture(labDb(), recorded, marks);
    const fixture = { ...recorded, expected: expectedOf(record.findings), turns: marks };
    expect(fixture.expected.map((item) => item.invariant)).toContain(Invariant.goal);
    const reduced = await reduceFixture(labDb(), fixture);
    expect(reduced.maxTurns).toBe(1);
    expect(reduced.tape.patient).toEqual([]);
    expect(reduced.expected).toEqual(fixture.expected);
  });
});
