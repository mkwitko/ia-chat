// H-85: the evaluation lab. Simulated patients talk to the REAL worker turn (prefilters, Jev,
// model, validator, agenda and deposit tools, send lock) on an isolated "_eval" database, one
// fictitious tenant per conversation seeded from a matrix cell. Only WhatsApp, Google Calendar
// and the clock are fake. Afterwards a deterministic auditor reads the database, and one judge
// grades naturalness. Every outside answer is taped; failures become replayable fixtures.
//   scripts/lab-db.sh                                      create and migrate the lab database
//   pnpm lab --estimate                                     cost of the whole matrix; calls nothing
//   pnpm lab --sample 150 --estimate
//   pnpm lab --sample 3 --yes --max-usd 0.2                 smoke (paid: ask the owner first)
//   pnpm lab --replay                                       fixtures again, no network
//   pnpm lab --collection adversarial --estimate            faults and races (chaos.ts), apart
// Resumable: ids already in --out are skipped. Stops before --max-usd (default 2) or --max-neurons.
import { aiEnvSchema, gatewayModelResolver, routeTable, typeSafeJudge } from '@app/ai';
import {
  appendRecord,
  chatFor,
  createBudget,
  DEFAULT_JUDGE,
  DEFAULT_MAX_NEURONS,
  DEFAULT_PATIENT,
  MAX_PATIENT_TURNS,
  mapPool,
  readExamples,
  readRecords,
} from '@app/ai/lab';
import { createDb } from '@app/db';
import { parseArgs } from 'node:util';
import { LAB_CELLS } from './cell.ts';
import { costLine, measuredCost, plannedCost, times } from './estimate.ts';
import { expectedOf, readFixtures, replayFixture, saveFixture } from './fixtures.ts';
import { labDatabaseUrl, scrubRealAdapters } from './guard.ts';
import { labRecordSchema, runJob, type LabRecord } from './job.ts';
import { Collection, outFile, planBehavior, planChaos, planJobs } from './plan.ts';
import * as z from 'zod';
import { reportLines } from './report.ts';
import { createTape, TapeMode } from './tape.ts';
import { withoutJsonMode, type LabWiring } from './wiring.ts';
import { FailureSource, type LabJob } from './conversation.ts';
import { Cluster } from './findings.ts';
import { ALL_PERSONAS } from '@app/ai/lab';

const CONCURRENCY = 3;
const DB_POOL = 6;
const DEFAULT_MAX_USD = 2;
const SMOKE_SAMPLE = 150;
const NOT_REPRODUCIBLE = new Set<string>([Cluster.simulator, Cluster.judgeError]);
const { values } = parseArgs({
  options: {
    sample: { type: 'string' },
    personas: { type: 'string' },
    turns: { type: 'string', default: String(MAX_PATIENT_TURNS) },
    patient: { type: 'string', default: DEFAULT_PATIENT },
    judge: { type: 'string', default: DEFAULT_JUDGE },
    jev: { type: 'boolean', default: false },
    collection: { type: 'string', default: Collection.configurational },
    out: { type: 'string' },
    'max-usd': { type: 'string', default: String(DEFAULT_MAX_USD) },
    'max-neurons': { type: 'string', default: String(DEFAULT_MAX_NEURONS) },
    estimate: { type: 'boolean', default: false },
    replay: { type: 'boolean', default: false },
    yes: { type: 'boolean', default: false },
  },
});

const env = { ...process.env };
const labUrl = labDatabaseUrl(env);
scrubRealAdapters(process.env);
const routes = routeTable(env.AI_ROUTES);
const turns = Number(values.turns);
const collection = z.enum(Collection).parse(values.collection);
const out = values.out ?? outFile(collection);
const records = () => readRecords(out, labRecordSchema).filter((r) => r.collection === collection);
const names = values.personas?.split(',');
const sample = values.sample === undefined ? undefined : Number(values.sample);
const PLANS: Record<Collection, () => LabJob[]> = {
  configurational: () => planJobs(sample),
  adversarial: planChaos,
  behavioral: planBehavior,
};
const planned = PLANS[collection]();
const todo = planned
  .filter((job) => !names || names.includes(job.evalCase.id))
  .filter((job) => !new Set(records().map((record) => record.id)).has(job.id));
const perConversation =
  measuredCost(records()) ??
  plannedCost({ routes, patient: values.patient, judge: values.judge, turns });
const db = createDb(labUrl, { max: DB_POOL });

if (values.replay) await replayAll();
else await liveRun();
await db.client.$disconnect();

async function replayAll(): Promise<void> {
  let changed = 0;
  for (const { name, fixture } of readFixtures()) {
    const record = await replayFixture(db, fixture);
    const same = JSON.stringify(expectedOf(record.findings)) === JSON.stringify(fixture.expected);
    if (!same) changed += 1;
    console.log(`${same ? 'igual' : 'MUDOU'} ${name}`);
  }
  console.log(`${String(changed)} fixture(s) mudaram.`);
}

async function liveRun(): Promise<void> {
  console.log(`Coleção ${collection}.`);
  console.log(
    costLine(`${String(todo.length)} conversas a rodar`, times(perConversation, todo.length)),
  );
  if (collection === Collection.configurational) matrixLines();
  if (values.estimate) return;
  if (!values.yes || !todo.length) {
    if (todo.length) console.log('Nada foi chamado. Rode de novo com --yes (chamadas pagas).');
    for (const text of reportLines(records())) console.log(text);
    return;
  }
  await simulate();
  for (const text of reportLines(records())) console.log(text);
}

function matrixLines(): void {
  const full = ALL_PERSONAS.length * LAB_CELLS.length;
  console.log(
    `Matriz: ${String(LAB_CELLS.length)} células × ${String(ALL_PERSONAS.length)} personas = ${String(full)} conversas.`,
  );
  console.log(costLine(`--sample ${String(SMOKE_SAMPLE)}`, times(perConversation, SMOKE_SAMPLE)));
  console.log(costLine(`Matriz inteira (${String(full)})`, times(perConversation, full)));
}

async function simulate(): Promise<void> {
  const aiEnv = aiEnvSchema.parse(env);
  const resolver = gatewayModelResolver(aiEnv);
  const budget = createBudget({
    maxUsd: Number(values['max-usd']),
    maxNeurons: Number(values['max-neurons']),
  });
  const chats = { env, resolver: () => resolver };
  const jev = values.jev && aiEnv.TYPESAFE_API_KEY ? typeSafeJudge(aiEnv.TYPESAFE_API_KEY) : null;
  if (values.jev && !jev) throw new Error('--jev needs TYPESAFE_API_KEY');
  const wiring: LabWiring = {
    db,
    routes,
    jev: values.jev,
    live: {
      resolver,
      jev,
      patient: { model: values.patient, chat: chatFor(values.patient, chats) },
      judge: { model: values.judge, chat: withoutJsonMode(chatFor(values.judge, chats)) },
      budget,
    },
  };
  const halt: { reason: string | null } = { reason: null };
  const stop = () => (halt.reason ??= budget.stopReason(perConversation));
  await mapPool(todo, CONCURRENCY, async (job) => {
    if (!stop()) await runOne(wiring, job, stop);
  });
  console.log(costLine('Gasto', budget.spent()));
  if (halt.reason) console.log(`Parou: ${halt.reason}`);
}

async function runOne(wiring: LabWiring, job: LabJob, stop: () => string | null): Promise<void> {
  const tape = createTape(TapeMode.record);
  const examples = readExamples();
  const record: LabRecord = await runJob(job, { wiring, tape, maxTurns: turns, stop, examples });
  appendRecord(out, record);
  const reproducible =
    record.error?.source !== FailureSource.budget &&
    record.error?.source !== FailureSource.simulator &&
    record.findings.some((item) => !NOT_REPRODUCIBLE.has(item.cluster));
  const saved = reproducible
    ? ` → ${saveFixture(record, { job, maxTurns: turns, tape: tape.data })}`
    : '';
  const broken = record.findings.map((item) => item.invariant).join(', ');
  console.log(`${record.passed ? 'ok' : 'falhou'} ${record.id} ${broken}${saved}`);
}
