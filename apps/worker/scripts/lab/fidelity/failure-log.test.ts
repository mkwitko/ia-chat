import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { ScenarioRun } from '../scenario/runner.ts';
import { fakeRecord } from './fake-records.ts';
import { blockedLines, failureFile, saveFailure } from './failure-log.ts';

// H-156: a failing live scenario keeps its conversation for diagnosis; a pass or a worst tape that
// fails on purpose keeps nothing. Fictitious lines.

const LINES = [
  { speaker: 'patient', text: 'Pode ser quinta.' },
  { speaker: 'clinic', text: 'Agendei para quinta às 9h.' },
];
const run = {
  error: null,
  conversation: { lines: LINES },
  turns: [
    {
      tools: [{ name: 'agendar', args: {} }],
      sent: ['Agendei.'],
      state: {},
      blockedDrafts: [{ attempt: 2, violations: ['unknown_price'], text: 'Custa R$ 99,00.' }],
    },
  ],
} as unknown as ScenarioRun;

const dirs: string[] = [];
const tmp = () => {
  const dir = mkdtempSync(join(tmpdir(), 'failures-'));
  dirs.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('saveFailure (H-156)', () => {
  it('saves the conversation, the tools and the failed assertions of a failed run', () => {
    const dir = tmp();
    const record = fakeRecord({ scenario: 'fidelidade-a', passed: false });
    const file = saveFailure({ record, run }, dir);
    expect(file).toBe(join(dir, failureFile(record)));
    const saved = JSON.parse(readFileSync(file ?? '', 'utf8')) as Record<string, unknown>;
    expect(saved).toMatchObject({ failures: record.failures, lines: LINES });
    expect(JSON.stringify(saved)).toContain('agendar');
  });

  it('keeps the blocked draft text and violation names per turn (H-197)', () => {
    const dir = tmp();
    const record = fakeRecord({ scenario: 'fidelidade-b', passed: false });
    const saved = JSON.parse(readFileSync(saveFailure({ record, run }, dir) ?? '', 'utf8')) as {
      turns: { blocked: unknown }[];
    };
    expect(saved.turns[0]?.blocked).toEqual([
      { attempt: 2, violations: ['unknown_price'], text: 'Custa R$ 99,00.' },
    ]);
    expect(blockedLines(run)).toEqual(['  rascunho bloqueado (unknown_price): Custa R$ 99,00.']);
  });

  it.each([
    ['a pass', { passed: true }],
    ['a worst tape that fails on purpose', { passed: false, expectedPass: false }],
  ])('saves nothing for %s', (_, input) => {
    const dir = tmp();
    expect(saveFailure({ record: fakeRecord(input), run }, dir)).toBeNull();
    expect(readdirSync(dir)).toEqual([]);
  });

  it('names the file safely', () => {
    expect(failureFile(fakeRecord({ scenario: 'a/b c' }))).toBe('a_b_c_1.json');
  });
});
