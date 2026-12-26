import { aiEnvSchema, gatewayModelResolver, typeSafeJudge } from '@app/ai';
import { appendRecord, createBudget, type Budget, type Hold, type RouteTable } from '@app/ai/lab';
import type { Db } from '@app/db';
import { FailureSource, type LabJob } from './conversation.ts';
import { Cluster } from './findings.ts';
import {
  expectedOf,
  readFixture,
  type Fixture,
  replayFixture,
  saveFixture,
  writeFixture,
} from './fixtures.ts';
import { unlinkSync } from 'node:fs';
import { runJob, type LabRecord } from './job.ts';
import { addNeurons, quotaMessage } from './quota.ts';
import { reduceFixture } from './reduce.ts';
import { createTape, TapeMode, type TurnMark } from './tape.ts';
import { roleSource, type RoleChoice } from './providers.ts';
import { promptVersion } from './version.ts';
import { reviewJudge } from './review-judge.ts';
import type { LabWiring } from './wiring.ts';

// H-85: the paid side of the lab: live wiring under a spending ceiling, and one recorded
// conversation (result line, fixture when it failed reproducibly, then the fixture reduced).

const SUSPICION_ONLY = 'só juiz ou checagem heurística';
const NOT_REPRODUCIBLE = new Set<string>([Cluster.simulator, Cluster.judgeError]);

export interface LiveOptions {
  db: Db;
  env: Record<string, string | undefined>;
  routes: RouteTable;
  patient: RoleChoice;
  jev: boolean;
  maxUsd: number;
  maxNeurons: number;
  maxGeminiRequests: number;
}

export function liveWiring(options: LiveOptions): { wiring: LabWiring; budget: Budget } {
  const { db, env, routes } = options;
  const aiEnv = aiEnvSchema.parse(env);
  const resolver = gatewayModelResolver(aiEnv);
  const budget = createBudget({ maxUsd: options.maxUsd, maxNeurons: options.maxNeurons });
  const chats = { env, resolver: () => resolver, maxGeminiRequests: options.maxGeminiRequests };
  const jev = options.jev && aiEnv.TYPESAFE_API_KEY ? typeSafeJudge(aiEnv.TYPESAFE_API_KEY) : null;
  if (options.jev && !jev) throw new Error('--jev needs TYPESAFE_API_KEY');
  const live = {
    resolver,
    jev,
    patient: roleSource(options.patient, chats),
    judge: reviewJudge({ env, budget, db }),
    budget,
  };
  return { wiring: { db, routes, jev: options.jev, live }, budget };
}

export interface RunOne {
  wiring: LabWiring;
  out: string;
  maxTurns: number;
  stop: () => string | null;
  /** H-99: this conversation's share of the ceiling, reserved before it started. */
  hold?: Hold;
  /** H-260: the fixture this conversation records again; it is never lost, fixed or not. */
  regression?: { path: string; fixture: Fixture } | undefined;
}

/** One live conversation; a reproducible failure is saved as a fixture and then reduced. */
export async function runOne(job: LabJob, options: RunOne) {
  const { wiring, out, maxTurns, stop, hold, regression } = options;
  const tape = createTape(TapeMode.record);
  const marks: TurnMark[] = [];
  const record = await runJob(job, { wiring, tape, maxTurns, stop, marks, hold });
  addNeurons(record.neurons);
  // A quota or the ceiling cut it short: nothing to learn, not a failure (a resume reruns it).
  const quota = quotaMessage(record);
  if (quota || record.error?.source === FailureSource.budget) return { record, saved: null, quota };
  appendRecord(out, record);
  const version = promptVersion(wiring.routes);
  const failed = reproducible(record);
  const saved =
    failed || regression
      ? saveFixture(record, { job, maxTurns, tape: tape.data, version, turns: marks })
      : null;
  const reproduced = saved !== null && (await confirmSaved(wiring.db, saved));
  // Fixed: the new tape stays, expecting no finding. Not replayable: the old one goes back.
  if (!reproduced && regression) writeFixture(regression.path, regression.fixture);
  if (reproduced && failed) await reduceSaved(wiring.db, saved);
  return { record, saved: reproduced && failed ? saved : null, quota: null };
}

function reproducible(record: LabRecord): boolean {
  return (
    record.error?.source !== FailureSource.simulator &&
    record.findings.some((item) => !NOT_REPRODUCIBLE.has(item.cluster))
  );
}

/**
 * The saved fixture replayed at once: a failure the tape reproduces is the product's (it stays);
 * one it does not is only a suspicion, and the fixture is removed.
 */
async function confirmSaved(db: Db, path: string): Promise<boolean> {
  const fixture = readFixture(path);
  const replayed = await replayFixture(db, fixture).catch(() => null);
  const same =
    replayed !== null &&
    JSON.stringify(expectedOf(replayed.findings)) === JSON.stringify(fixture.expected);
  if (!same) unlinkSync(path);
  return same;
}

/** The saved fixture cut to its smallest failing form, replayed from its tape only. */
export async function reduceSaved(db: Db, path: string): Promise<number> {
  const fixture = readFixture(path);
  const reduced = await reduceFixture(db, fixture);
  const removed = (fixture.turns?.length ?? 0) - (reduced.turns?.length ?? 0);
  if (removed) writeFixture(path, reduced);
  return removed;
}

/**
 * ok; a failure the tape reproduced (fixture); or a suspicion: the judge or the heuristic
 * checks only, or a finding the replay did not reproduce. Ids and invariants, no message text.
 */
export function verdictLine(record: LabRecord, saved: string | null): string {
  const broken = record.findings.map((item) => item.invariant).join(', ');
  if (record.passed) return `ok ${record.id}`;
  if (saved) return `falhou (reproduzida) ${record.id} ${broken} → ${saved}`;
  return `suspeita ${record.id} ${broken || SUSPICION_ONLY}`;
}
