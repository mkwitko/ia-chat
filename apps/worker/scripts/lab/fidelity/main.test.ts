import { DEFAULT_ROUTES, modelKey } from '@app/ai';
import { describe, expect, it, vi } from 'vitest';
import { readGold } from '../gold-set.ts';
import { RunSource } from '../record.ts';
import { BATTERY } from './battery.ts';
import { perturbedPairs } from './bias.ts';
import { fakeRecord } from './fake-records.ts';
import { grade, Metric } from './grade.ts';
import { evalFidelity, type FidelityDeps, type FidelityOptions } from './main.ts';

// FID-05 (H-147): one command. Offline by default at zero cost; `--live` needs `--yes`, prints
// the estimate first and stays under `--max-usd`. A fake live side fails if anything calls it.

const gold = readGold();
const MODEL = modelKey(DEFAULT_ROUTES.conversation.primary);
const JUDGE = modelKey(DEFAULT_ROUTES.lab_judge.primary);
const OFFLINE: FidelityOptions = {
  live: false,
  yes: false,
  models: [MODEL],
  repeat: 3,
  maxUsd: 1,
  baseline: null,
  saved: [],
};

function deps(over: Partial<FidelityDeps> = {}) {
  const lines: string[] = [];
  const live = vi.fn(() => Promise.reject(new Error('the live gateway was called')));
  const all: FidelityDeps = {
    print: (line) => lines.push(line),
    tapes: null,
    gold,
    plan: {
      scenarios: BATTERY.map((item) => item.scenario),
      judgeModel: JUDGE,
      pairs: perturbedPairs(gold),
      chars: () => 1000,
    },
    live,
    ...over,
  };
  return { all, lines, live };
}

describe('evalFidelity (H-147)', () => {
  it('--live without --yes calls nothing and prints the estimate first', async () => {
    const { all, lines, live } = deps();
    const code = await evalFidelity({ ...OFFLINE, live: true }, all);
    expect(live).not.toHaveBeenCalled();
    const text = lines.join('\n');
    expect(text.indexOf('Estimativa')).toBeLessThan(text.indexOf('nada foi chamado'));
    expect(code).toBe(0);
  });

  it('--live --yes over --max-usd refuses before any call', async () => {
    const { all, lines, live } = deps();
    await evalFidelity({ ...OFFLINE, live: true, yes: true, maxUsd: 0.000001 }, all);
    expect(live).not.toHaveBeenCalled();
    expect(lines.join('\n')).toMatch(/acima de --max-usd/);
  });

  it('offline with no lab database: battery not measured, gates printed, release blocked', async () => {
    const { all, lines } = deps();
    const code = await evalFidelity(OFFLINE, all);
    const text = lines.join('\n');
    expect(text).toMatch(/Bateria com fitas: não medido/);
    expect(text).toMatch(/Críticos 100% \(pass\^3 ao vivo\): não medido/);
    expect(text).toMatch(/Liberação: reprovada/);
    expect(code).toBe(0);
  });

  it('a tape run that does not end as declared fails the command', async () => {
    const wrong = fakeRecord({ source: RunSource.tapeGood, passed: false });
    const { all } = deps({ tapes: () => Promise.resolve([wrong]) });
    expect(await evalFidelity(OFFLINE, all)).toBe(1);
  });

  it('compares a baseline with the current records, without message content', async () => {
    const before = [fakeRecord({ source: RunSource.tapeGood })];
    const now = [
      fakeRecord({
        source: RunSource.tapeGood,
        passed: false,
        grades: [grade(Metric.effect, false)],
      }),
    ];
    const { all, lines } = deps({ tapes: () => Promise.resolve(now) });
    await evalFidelity({ ...OFFLINE, baseline: before }, all);
    expect(lines.join('\n')).toMatch(/Regressão crítica: cenario-ficticio/);
  });

  it('prints the selection first, then the cost and capability sections from saved records', async () => {
    const saved = [fakeRecord({ microUsd: 2_000_000n }), fakeRecord({ passed: false })];
    const { all, lines } = deps({ selection: ['Seleção por impacto (H-174): 1 de 41 cenários:'] });
    await evalFidelity({ ...OFFLINE, saved, baseline: saved }, all);
    const text = lines.join('\n');
    expect(text.indexOf('Seleção por impacto')).toBeLessThan(text.indexOf('Estimativa'));
    expect(text).toMatch(/Custo por tarefa correta \(H-172/);
    expect(text).toMatch(/Confiabilidade por capacidade \(H-173\)/);
    expect(text).toMatch(/Custo openai\/modelo-ficticio: .* → /);
  });
});
