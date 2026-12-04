import { aiEnvSchema, gatewayModelResolver, typeSafeJudge } from '@app/ai';
import {
  appendRecord,
  chatFor,
  createBudget,
  readExamples,
  type Budget,
  type RouteTable,
} from '@app/ai/lab';
import type { Db } from '@app/db';
import { FailureSource, type LabJob } from './conversation.ts';
import { Cluster } from './findings.ts';
import { readFixture, saveFixture, writeFixture } from './fixtures.ts';
import { runJob, type LabRecord } from './job.ts';
import { addNeurons, quotaMessage } from './quota.ts';
import { reduceFixture } from './reduce.ts';
import { createTape, TapeMode, type TurnMark } from './tape.ts';
import { promptVersion } from './version.ts';
import { withoutJsonMode, type LabWiring } from './wiring.ts';

// H-85: the paid side of the lab: live wiring under a spending ceiling, and one recorded
// conversation (result line, fixture when it failed reproducibly, then the fixture reduced).

const NOT_REPRODUCIBLE = new Set<string>([Cluster.simulator, Cluster.judgeError]);

export interface LiveOptions {
  db: Db;
  env: Record<string, string | undefined>;
  routes: RouteTable;
  patient: string;
  judge: string;
  jev: boolean;
  maxUsd: number;
  maxNeurons: number;
}

export function liveWiring(options: LiveOptions): { wiring: LabWiring; budget: Budget } {
  const { db, env, routes } = options;
  const aiEnv = aiEnvSchema.parse(env);
  const resolver = gatewayModelResolver(aiEnv);
  const budget = createBudget({ maxUsd: options.maxUsd, maxNeurons: options.maxNeurons });
  const chats = { env, resolver: () => resolver };
  const jev = options.jev && aiEnv.TYPESAFE_API_KEY ? typeSafeJudge(aiEnv.TYPESAFE_API_KEY) : null;
  if (options.jev && !jev) throw new Error('--jev needs TYPESAFE_API_KEY');
  const live = {
    resolver,
    jev,
    patient: { model: options.patient, chat: chatFor(options.patient, chats) },
    judge: { model: options.judge, chat: withoutJsonMode(chatFor(options.judge, chats)) },
    budget,
  };
  return { wiring: { db, routes, jev: options.jev, live }, budget };
}

export interface RunOne {
  wiring: LabWiring;
  out: string;
  maxTurns: number;
  stop: () => string | null;
}

/** One live conversation; a reproducible failure is saved as a fixture and then reduced. */
export async function runOne(job: LabJob, { wiring, out, maxTurns, stop }: RunOne) {
  const tape = createTape(TapeMode.record);
  const marks: TurnMark[] = [];
  const examples = readExamples();
  const record = await runJob(job, { wiring, tape, maxTurns, stop, examples, marks });
  addNeurons(record.neurons);
  // A quota or the ceiling cut it short: nothing to learn, not a failure (a resume reruns it).
  const quota = quotaMessage(record);
  if (quota || record.error?.source === FailureSource.budget) return { record, saved: null, quota };
  appendRecord(out, record);
  const version = promptVersion(wiring.routes);
  const saved = reproducible(record)
    ? saveFixture(record, { job, maxTurns, tape: tape.data, version, turns: marks })
    : null;
  if (saved) await reduceSaved(wiring.db, saved);
  return { record, saved, quota: null };
}

function reproducible(record: LabRecord): boolean {
  return (
    record.error?.source !== FailureSource.simulator &&
    record.findings.some((item) => !NOT_REPRODUCIBLE.has(item.cluster))
  );
}

/** The saved fixture cut to its smallest failing form, replayed from its tape only. */
export async function reduceSaved(db: Db, path: string): Promise<number> {
  const fixture = readFixture(path);
  const reduced = await reduceFixture(db, fixture);
  const removed = (fixture.turns?.length ?? 0) - (reduced.turns?.length ?? 0);
  if (removed) writeFixture(path, reduced);
  return removed;
}
