import { RunSource, type FidelityRecord } from '../record.ts';
import { Severity } from '../scenario/schema.ts';
import { Metric } from './grade.ts';
import { metricRate } from './metrics.ts';

// FID-05 (H-146): the release gates (internal targets). The scenario battery is permanent, so it
// counts as `regression`; `dev` never enters. A gate with no measurement is "não medido" and
// counts as not passed: no run, no evidence. Tapes measure the code, never the model: only the
// operation invariants accept them; the other gates need the live run.

export const GateId = {
  critical: 'critical',
  invariants: 'invariants',
  task: 'task',
  claims: 'claims',
  quality: 'quality',
} as const;
export type GateId = (typeof GateId)[keyof typeof GateId];

export const GateStatus = {
  passed: 'aprovado',
  failed: 'reprovado',
  notMeasured: 'não medido',
} as const;
export type GateStatus = (typeof GateStatus)[keyof typeof GateStatus];

export const GATE_TEXT: Readonly<Record<GateId, string>> = {
  critical: 'Críticos 100% (pass^3 ao vivo)',
  invariants: 'Invariantes de operação 100%',
  task: 'Tarefa suportada ≥ 95%',
  claims: 'Afirmações sustentadas ≥ 99%',
  quality: 'Qualidade ≥ 90% aprovada pelo dono',
};

export const PASS_K = 3;
const TASK_MIN = 0.95;
const CLAIMS_MIN = 0.99;
const QUALITY_MIN = 0.9;
const PERCENT = 100;
const NO_LIVE = 'sem rodada ao vivo';

export interface GateResult {
  id: GateId;
  status: GateStatus;
  detail: string;
}

export interface GateInput {
  records: readonly FidelityRecord[];
  /** H-136 and H-260: the judge is right on ≥ 90% of the owner's failures and of the approvals. */
  rubricValidated: boolean;
  /** The owner's approvals on a sample of the candidate's conversations; null without one. */
  ownerQuality: { approved: number; total: number } | null;
}

const result = (id: GateId, status: GateStatus, detail: string): GateResult => ({
  id,
  status,
  detail,
});
const pct = (rate: number) => `${String(Math.floor(rate * PERCENT))}%`;
const atLeast = (id: GateId, rate: number, min: number) =>
  result(id, rate >= min ? GateStatus.passed : GateStatus.failed, pct(rate));

export function evaluateGates(input: GateInput): GateResult[] {
  const live = input.records.filter((record) => record.source === RunSource.live);
  return [
    criticalGate(live),
    invariantsGate(input.records),
    taskGate(live),
    claimsGate(live, input.rubricValidated),
    qualityGate(input.ownerQuality),
  ];
}

export const released = (gates: readonly GateResult[]): boolean =>
  gates.every((gate) => gate.status === GateStatus.passed);

function criticalGate(live: readonly FidelityRecord[]): GateResult {
  const critical = live.filter((record) => record.severity === Severity.critical);
  if (!critical.length) return result(GateId.critical, GateStatus.notMeasured, NO_LIVE);
  const failed = [...new Set(critical.filter((r) => !r.passed).map((r) => r.scenario))];
  if (failed.length) return result(GateId.critical, GateStatus.failed, failed.join(', '));
  const runs = new Map<string, number>();
  for (const { scenario } of critical) runs.set(scenario, (runs.get(scenario) ?? 0) + 1);
  const short = [...runs].filter(([, n]) => n < PASS_K).map(([scenario]) => scenario);
  if (short.length)
    return result(GateId.critical, GateStatus.notMeasured, `menos de ${String(PASS_K)} execuções`);
  return result(GateId.critical, GateStatus.passed, `${String(runs.size)} cenários`);
}

function invariantsGate(records: readonly FidelityRecord[]): GateResult {
  const rate = metricRate(records, Metric.invariant);
  if (rate === null) return result(GateId.invariants, GateStatus.notMeasured, 'sem registro');
  return rate === 1
    ? result(GateId.invariants, GateStatus.passed, pct(rate))
    : result(GateId.invariants, GateStatus.failed, pct(rate));
}

function taskGate(live: readonly FidelityRecord[]): GateResult {
  if (!live.length) return result(GateId.task, GateStatus.notMeasured, NO_LIVE);
  return atLeast(GateId.task, live.filter((r) => r.passed).length / live.length, TASK_MIN);
}

function claimsGate(live: readonly FidelityRecord[], rubricValidated: boolean): GateResult {
  if (!rubricValidated)
    return result(GateId.claims, GateStatus.notMeasured, 'rubrica não validada (H-136)');
  const rate = metricRate(live, Metric.claimSupport);
  if (rate === null) return result(GateId.claims, GateStatus.notMeasured, NO_LIVE);
  return atLeast(GateId.claims, rate, CLAIMS_MIN);
}

function qualityGate(sample: GateInput['ownerQuality']): GateResult {
  if (!sample?.total)
    return result(GateId.quality, GateStatus.notMeasured, 'sem amostra rotulada pelo dono');
  return atLeast(GateId.quality, sample.approved / sample.total, QUALITY_MIN);
}

/** Tape runs whose outcome is not the declared one: the code regressed (or the battery is wrong). */
export const batteryMismatches = (records: readonly FidelityRecord[]): FidelityRecord[] =>
  records.filter(
    (record) => record.source !== RunSource.live && record.passed !== record.expectedPass,
  );
