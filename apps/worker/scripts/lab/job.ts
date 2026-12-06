import {
  EndReason,
  judgeLines,
  simChecks,
  Speaker,
  Verdict,
  type Chat,
  type JudgeOutput,
  type readExamples,
} from '@app/ai/lab';
import type { TimedOutput } from './facts.ts';
import type { Db } from '@app/db';
import * as z from 'zod';
import { excuseJudge, judgeInput } from './judge-input.ts';
import { audit } from './audit.ts';
import { huntFindings } from './hunt.ts';
import { factCollector, type FactCollector } from './facts.ts';
import { chaosFindings } from './chaos-audit.ts';
import { createPort, type ChaosPort } from './chaos.ts';
import { behaviorPatient, type BehaviorScript } from './behavior.ts';
import { behaviorAudit } from './behavior-audit.ts';
import { findScript } from './seed-behavior.ts';
import { Collection, collectionOf } from './plan.ts';
import { labCellId } from './cell.ts';
import { clinicOf } from './clinic.ts';
import {
  FailureSource,
  runLabConversation,
  type LabConversation,
  type LabJob,
  type PatientTurn,
} from './conversation.ts';
import {
  Cluster,
  finding,
  findingSchema,
  Invariant,
  withoutLast,
  type Finding,
} from './findings.ts';
import { markOf, type Tape, type TurnMark } from './tape.ts';
import { jobWiring, type JobWiring, type LabWiring } from './wiring.ts';

// H-85: one job end to end: seed, converse through the real turn, audit the database, then one
// naturalness judgement. The verdict needs every invariant to hold; the judge can only fail it.

const judgeSchema = z.object({
  verdict: z.enum(Verdict),
  failures: z.array(z.string()),
  note: z.string(),
});

export const labRecordSchema = z.object({
  id: z.string(),
  collection: z.enum(Collection).default(Collection.configurational),
  /** The conversation's fictitious tenant in the lab database, to look at it afterwards. */
  tenantId: z.string().optional(),
  /** Behavioral collection: what the database ended with, and the metamorphic pair. */
  outcome: z.string().optional(),
  pair: z.string().optional(),
  persona: z.string(),
  cell: z.string(),
  jev: z.boolean(),
  endedBy: z.enum(EndReason),
  error: z.object({ source: z.enum(FailureSource), message: z.string() }).nullable(),
  findings: z.array(findingSchema),
  checks: z.array(z.string()),
  judge: judgeSchema.nullable(),
  passed: z.boolean(),
  microUsd: z.string(),
  neurons: z.number(),
  lines: z.array(z.object({ speaker: z.enum(Speaker), text: z.string() })),
});
export type LabRecord = z.infer<typeof labRecordSchema>;

export interface JobOptions {
  wiring: LabWiring;
  tape: Tape;
  maxTurns: number;
  stop: () => string | null;
  examples: ReturnType<typeof readExamples>;
  /** Filled with the tape positions at each patient turn (trace reduction, reduce.ts). */
  marks?: TurnMark[];
}

export async function runJob(job: LabJob, options: JobOptions): Promise<LabRecord> {
  const { wiring, tape } = options;
  const port = createPort(job.chaos);
  const wired = jobWiring(wiring, tape, port);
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
  const checks = simChecks(job.evalCase, run.lines, clinicOf(job.cell).business?.welcomeMessage);
  const tools = collector.outputs();
  const judged = await naturalness(job, { run, judge: wired.judge, options, tools });
  if (!judged.ok) findings.push(finding(Invariant.crashed, Cluster.judgeError, judged.reason));
  const judge = judged.ok ? judged.output : null;
  const cost = wired.cost();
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
    checks,
    judge,
    passed: !findings.length && !checks.length && judge?.verdict === Verdict.pass,
    microUsd: String(cost.microUsd),
    neurons: cost.neurons,
    lines: run.lines,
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

type Judged = { ok: true; output: JudgeOutput } | { ok: false; reason: string };

interface Naturalness {
  run: LabConversation;
  judge: Chat;
  options: JobOptions;
  tools: readonly TimedOutput[];
}

async function naturalness(
  job: LabJob,
  { run, judge, options, tools }: Naturalness,
): Promise<Judged> {
  if (!run.lines.length) return { ok: false, reason: 'conversa vazia' };
  const input = await judgeInput(options.wiring.db, { job, run, tools });
  try {
    return {
      ok: true,
      output: excuseJudge(job, await judgeLines(judge, input, options.examples), run.lines),
    };
  } catch (error) {
    // The judge's own error (HTTP status, JSON), never the conversation.
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}
