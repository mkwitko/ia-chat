import { simChecks, Verdict, type Hold, type JudgeOutput } from '@app/ai/lab';
import type { TimedOutput } from './facts.ts';
import type { Db } from '@app/db';
import { judgeInput } from './judge-input.ts';
import { estimateCost } from './review-judge.ts';
import { audit } from './audit.ts';
import { huntFindings } from './hunt.ts';
import { factCollector, type FactCollector } from './facts.ts';
import { chaosFindings } from './chaos-audit.ts';
import { createPort, type ChaosPort } from './chaos.ts';
import { behaviorPatient, type BehaviorScript } from './behavior.ts';
import { behaviorAudit } from './behavior-audit.ts';
import { findScript } from './seed-behavior.ts';
import { collectionOf } from './plan.ts';
import type { LabRecord } from './record.ts';
import { jobText } from './recorded.ts';
import { demote } from './text-checks.ts';
import { labCellId } from './cell.ts';
import { clinicOf } from './clinic.ts';
import {
  FailureSource,
  runLabConversation,
  type LabConversation,
  type LabJob,
  type PatientTurn,
} from './conversation.ts';
import { Cluster, finding, Invariant, withoutLast, type Finding } from './findings.ts';
import { markOf, type Tape, type TurnMark } from './tape.ts';
import { jobWiring, type JobWiring, type LabWiring } from './wiring.ts';

// H-85: one job end to end: seed, converse through the real turn, audit the database, then one
// naturalness judgement. The verdict needs every invariant to hold; the judge can only fail it.

const EMPTY = 'conversa vazia';
const UNJUDGED = 'sem juiz';
const NOTHING = 0n;

export { labRecordSchema, type LabRecord } from './record.ts';

export interface JobOptions {
  wiring: LabWiring;
  tape: Tape;
  maxTurns: number;
  stop: () => string | null;
  /** Filled with the tape positions at each patient turn (trace reduction, reduce.ts). */
  marks?: TurnMark[];
  /** H-99: the run's hold for this conversation; the judge checks the ceiling through it. */
  hold?: Hold | undefined;
}

export async function runJob(job: LabJob, options: JobOptions): Promise<LabRecord> {
  const { wiring, tape } = options;
  const port = createPort(job.chaos);
  const wired = jobWiring(wiring, tape, port);
  options.hold?.meter(wired.cost);
  const { script, ...patient } = actorOf(job, wired, { db: wiring.db, marks: options.marks });
  const collector = factCollector();
  const gateway = collector.wrap(wired.gateway);
  const deps = { db: wiring.db, gateway, port, ...patient };
  const run = await runLabConversation({ ...deps, ...options }, job);
  // A run stopped by the spending ceiling is unfinished, not a failure of the product.
  const crash = run.error?.source === FailureSource.budget ? null : run.error;
  const findings = crash ? [crashFinding(crash)] : [];
  const audited = await auditAll(job, { wiring, run, port, script, tape, collector });
  findings.push(...audited.findings);
  const studied = audited.outcome === undefined ? undefined : { outcome: audited.outcome };
  const tools = collector.outputs();
  const judged = await naturalness(job, { run, wiring, tools, hold: options.hold });
  if (judged?.ok === false)
    findings.push(finding(Invariant.crashed, Cluster.judgeError, judged.reason));
  const cost = { ...wired.cost(), judge: judged?.ok ? judged.microUsd : NOTHING };
  return {
    id: job.id,
    collection: collectionOf(job),
    tenantId: run.seeded.tenantId,
    ...(studied && { outcome: studied.outcome }),
    ...(script?.pair && { pair: script.pair }),
    persona: job.evalCase.id,
    cell: labCellId(job.cell),
    jev: wiring.jev,
    endedBy: run.endedBy,
    error: run.error,
    findings,
    ...graded(job, { lines: run.lines, findings, judged }),
    tools: [...tools],
    ...(judged?.input && { judgeInput: judged.input }),
    microUsd: String(cost.microUsd + cost.judge),
    neurons: cost.neurons,
    lines: run.lines,
  };
}

/**
 * The heuristic and (H-96) deterministic text checks, the judge with the tags a passing check
 * covers moved to advisory, and the verdict: every invariant, check and the judge must pass.
 */
function graded(
  job: LabJob,
  { lines, findings, judged }: { lines: LabRecord['lines']; findings: Finding[]; judged: Judged },
) {
  const checks = simChecks(job.evalCase, lines, clinicOf(job.cell).business?.welcomeMessage);
  const text = jobText(job, lines);
  const demoted = judged?.ok ? demote(judged.output, text.passed) : null;
  const judge = demoted?.judge ?? null;
  const clean = !findings.length && !checks.length && !text.failures.length;
  return {
    checks,
    textChecks: text.failures,
    advisory: demoted?.advisory ?? [],
    judge,
    passed: clean && judge?.verdict === Verdict.pass,
  };
}

/** The patient: the behavioral script when the job has one, the persona model otherwise. */
function actorOf(
  job: LabJob,
  wired: JobWiring,
  { db, marks }: { db: Db; marks?: TurnMark[] | undefined },
) {
  const script = job.behavior === undefined ? undefined : findScript(job.behavior);
  const actor = script && behaviorPatient(script, { chat: wired.patientChat, db });
  const patient = actor?.turn ?? wired.patient;
  const marked: PatientTurn = (...args) => {
    marks?.push(markOf(wired.tape));
    return patient(...args);
  };
  return { script, patient: marked, gapMinutes: actor?.gapMinutes };
}

interface AuditAll {
  wiring: LabWiring;
  run: LabConversation;
  port: ChaosPort;
  script: BehaviorScript | undefined;
  tape: Tape;
  collector: FactCollector;
}

/** The common invariants, then the ones of the job's collection (adversarial, behavioral). */
async function auditAll(job: LabJob, input: AuditAll) {
  const { wiring, run, port, script, tape, collector } = input;
  const tools = collector.facts();
  const common = await audit(wiring.db, { job, run, jev: wiring.jev, tools });
  const modelCalls = tape.data.model.length;
  const chaos = await chaosFindings(wiring.db, { port, run, modelCalls });
  const studied = script && (await behaviorAudit(wiring.db, { script, run }));
  const { mission } = job;
  const hunted = mission ? await huntFindings(wiring.db, { mission, run, common }) : [];
  // Replay cut a turn at the end of the tape: that turn's failure is the tape's, not the code's.
  const audited = run.tapeEnded ? withoutLast(common, Invariant.turnFailed) : common;
  return {
    findings: [...audited, ...chaos, ...(studied?.findings ?? []), ...hunted],
    outcome: studied?.outcome,
  };
}

function crashFinding(error: { source: FailureSource; message: string }): Finding {
  const cluster = error.source === FailureSource.simulator ? Cluster.simulator : Cluster.state;
  return finding(Invariant.crashed, cluster, error.source);
}

/** null: nothing judged (replay, where the tape answers the conversation and no judge is live). */
type JudgeInput = Awaited<ReturnType<typeof judgeInput>>;
type Judged =
  | { ok: true; output: JudgeOutput; microUsd: bigint; input: JudgeInput }
  | { ok: false; reason: string; input?: JudgeInput }
  | null;

interface Naturalness {
  run: LabConversation;
  wiring: LabWiring;
  tools: readonly TimedOutput[];
  hold?: Hold | undefined;
}

/** H-97: the paid judge (review-judge.ts), under the run's ceiling like the conversation. */
async function naturalness(
  job: LabJob,
  { run, wiring, tools, hold }: Naturalness,
): Promise<Judged> {
  const judge = wiring.live?.judge;
  if (!judge || !wiring.live) return null;
  if (!run.lines.length) return { ok: false, reason: EMPTY };
  const input = await judgeInput(wiring.db, { job, run, tools });
  const check = hold ?? wiring.live.budget;
  const capped = check.stopReason(estimateCost(judge.model, judge.chars(input)));
  if (capped) return { ok: false, reason: `${UNJUDGED}: ${capped}` };
  try {
    const { output, microUsd } = await judge.judge(input, job, {
      lines: run.lines,
      tenantId: run.seeded.tenantId,
    });
    return { ok: true, output, microUsd, input };
  } catch (error) {
    // The judge's own error (HTTP status, JSON), never the conversation.
    return { ok: false, reason: error instanceof Error ? error.message : String(error), input };
  }
}
