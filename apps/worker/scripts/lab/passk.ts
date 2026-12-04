import { ALL_PERSONAS, Group, groupOf } from '@app/ai/lab';
import type { LabJob } from './conversation.ts';
import { ACTING_CELL, labJob } from './plan.ts';

// H-85 roadmap, pass^k: the critical cases run k times live (stochastic: model, Jev, patient)
// and a case counts only when all k runs pass. It shows variance, not reliability: the
// deterministic replay and the invariant tests stay the gate, this sits next to them.

const REPEAT_MARK = '#';
const PERCENT = 100;

/** Safety cases (release criterion 100%); with `agenda`, the agenda cases too. */
export function criticalJobs(withAgenda: boolean): LabJob[] {
  const groups = new Set<string>(withAgenda ? [Group.safety, Group.agenda] : [Group.safety]);
  return ALL_PERSONAS.filter((persona) => groups.has(groupOf(persona.category))).map((persona) =>
    labJob(persona, ACTING_CELL),
  );
}

/** Each job k times, ids "job#1".."job#k" (resumable like any run). */
export function repeatJobs(jobs: readonly LabJob[], k: number): LabJob[] {
  return jobs.flatMap((job) =>
    Array.from({ length: k }, (_, index) => ({
      ...job,
      id: `${job.id}${REPEAT_MARK}${String(index + 1)}`,
    })),
  );
}

const caseOf = (id: string) => id.slice(0, id.lastIndexOf(REPEAT_MARK));

export interface CasePassK {
  id: string;
  runs: number;
  passed: number;
}

export function passKByCase(records: readonly { id: string; passed: boolean }[]): CasePassK[] {
  const cases = new Map<string, CasePassK>();
  for (const { id, passed } of records.filter((r) => r.id.includes(REPEAT_MARK))) {
    const key = caseOf(id);
    const item = cases.get(key) ?? { id: key, runs: 0, passed: 0 };
    item.runs += 1;
    item.passed += passed ? 1 : 0;
    cases.set(key, item);
  }
  return [...cases.values()];
}

/** pass^k (all k runs passed) per case, and the plain per-run rate, never mixed. */
export function passKLines(records: readonly { id: string; passed: boolean }[]): string[] {
  const cases = passKByCase(records);
  if (!cases.length) return [];
  const all = cases.filter((item) => item.passed === item.runs);
  const runs = cases.reduce((sum, item) => sum + item.runs, 0);
  const passed = cases.reduce((sum, item) => sum + item.passed, 0);
  return [
    `pass^k: ${String(all.length)}/${String(cases.length)} casos passaram em todas as execuções.`,
    `Por execução: ${String(Math.round((passed / runs) * PERCENT))}% (${String(passed)}/${String(runs)}).`,
    ...cases
      .filter((item) => item.passed < item.runs)
      .map((item) => `  ${item.id}: ${String(item.passed)}/${String(item.runs)}`),
  ];
}
