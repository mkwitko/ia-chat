// H-85: the evaluation lab. Simulated patients talk to the REAL worker turn (prefilters, Jev,
// model, validator, agenda tools, send lock) on an isolated "_eval" database, one
// fictitious tenant per conversation seeded from a matrix cell. Only WhatsApp, Google Calendar
// and the clock are fake. Afterwards a deterministic auditor reads the database, and one judge
// grades naturalness (H-97: the paid lab_judge route with the weekly review's rubric, plus Jev). Every outside answer is taped; failures become replayable fixtures.
//   scripts/lab-db.sh                                      create and migrate the lab database
//   pnpm lab --estimate                                     cost of the whole matrix; calls nothing
//   pnpm lab --sample 3 --yes --max-usd 0.2                 smoke (paid: ask the owner first)
//   pnpm lab --collection adversarial|behavioral --estimate the other collections, apart
//   pnpm lab --replay                                       fixtures again, no network
//   pnpm lab --reduce                                       cut fixtures to their fewest turns
//   pnpm lab --rerun-stale --yes --max-usd 0.2              stale fixtures recorded again, live
//   pnpm lab --repeat 5 --yes --max-usd 0.5 [--agenda]      pass^k of the critical cases
//   pnpm lab --profile pilot --estimate                     the pilot clinic on every cell (H-89)
//   pnpm lab --collection bug_hunt --tactics --estimate     missions × persuasion tactics
//   pnpm lab --traits --sample 20 --estimate                personas with pairwise behaviour traits
//   pnpm lab --personas a,b --cells agenda-on,pro-off       only these personas and cell ids
//   pnpm lab --collection X --daily --yes --max-usd 0.04    today's window (lab-daily.yml, H-89)
// Patient: --patient-provider auto|gemini|workers-ai (auto: Gemini when GEMINI_API_KEY is set;
// explicit never falls back, H-93); --gemini-patient, --patient.
// Resumable: ids already in --out are skipped. Stops before --max-usd (default 2, the assistant
// and the judge together) or --max-neurons.
import { modelKey, routeTable, Task } from '@app/ai';
import {
  DEFAULT_MAX_NEURONS,
  DEFAULT_PATIENT,
  GEMINI_FREE_REQUESTS_PER_DAY,
  MAX_PATIENT_TURNS,
  mapPool,
  addCost,
  readRecords,
  ZERO_COST,
} from '@app/ai/lab';
import { createDb } from '@app/db';
import { rmSync } from 'node:fs';
import { parseArgs } from 'node:util';
import * as z from 'zod';
import { LabProfile } from './cell.ts';
import type { LabJob } from './conversation.ts';
import { DAILY_TOTAL, dailyShare, dailyWindow, dayNumber, trackOf } from './daily.ts';
import { costLine, judgeReserve, measuredCost, plannedCost, times } from './estimate.ts';
import { fixtureJob, isStale, readFixtures } from './fixtures.ts';
import { labDatabaseUrl, scrubRealAdapters } from './guard.ts';
import { labRecordSchema } from './job.ts';
import { liveWiring, runOne, verdictLine } from './live.ts';
import { reduceAll, replayAll } from './offline.ts';
import { criticalJobs, passKLines, repeatJobs } from './passk.ts';
import { Collection, outFile, planBehavior, planChaos, planHunt, planJobs } from './plan.ts';
import { ChatProvider, chatProviderSchema, GEMINI_PATIENT, primaryModel } from './providers.ts';
import { neuronsToday } from './quota.ts';
import { rerunLines } from './rerun.ts';
import { reportLines } from './report.ts';
import { promptVersion } from './version.ts';

const CONCURRENCY = 3;
const DB_POOL = 6;
const DEFAULT_MAX_USD = 2;
const DATA_DIR = new URL('./data/', import.meta.url).pathname;
const { values } = parseArgs({
  options: {
    sample: { type: 'string' },
    personas: { type: 'string' },
    cells: { type: 'string' },
    turns: { type: 'string', default: String(MAX_PATIENT_TURNS) },
    patient: { type: 'string', default: DEFAULT_PATIENT },
    'gemini-patient': { type: 'string', default: GEMINI_PATIENT },
    'patient-provider': { type: 'string', default: ChatProvider.auto },
    'max-gemini-requests': { type: 'string', default: String(GEMINI_FREE_REQUESTS_PER_DAY) },
    jev: { type: 'boolean', default: false },
    collection: { type: 'string', default: Collection.configurational },
    profile: { type: 'string', default: LabProfile.battery },
    daily: { type: 'boolean', default: false },
    out: { type: 'string' },
    repeat: { type: 'string' },
    agenda: { type: 'boolean', default: false },
    tactics: { type: 'boolean', default: false },
    traits: { type: 'boolean', default: false },
    'rerun-stale': { type: 'boolean', default: false },
    'max-usd': { type: 'string', default: String(DEFAULT_MAX_USD) },
    'max-neurons': { type: 'string', default: String(DEFAULT_MAX_NEURONS) },
    estimate: { type: 'boolean', default: false },
    replay: { type: 'boolean', default: false },
    reduce: { type: 'boolean', default: false },
    yes: { type: 'boolean', default: false },
  },
});

const env = { ...process.env };
const labUrl = labDatabaseUrl(env);
scrubRealAdapters(process.env);
const routes = routeTable(env.AI_ROUTES);
const turns = Number(values.turns);
const collection = z.enum(Collection).parse(values.collection);
const profile = z.enum(LabProfile).parse(values.profile);
const repeat =
  values.repeat === undefined ? 0 : z.coerce.number().int().positive().parse(values.repeat);
const stale = values['rerun-stale']
  ? readFixtures().filter(({ fixture }) => isStale(fixture, promptVersion(routes)))
  : [];
const patient = {
  provider: chatProviderSchema.parse(values['patient-provider']),
  gemini: values['gemini-patient'],
  workersAi: values.patient,
};
const out = values.out ?? outPath();
const records = () => readRecords(out, labRecordSchema).filter((r) => r.collection === collection);
const db = createDb(labUrl, { max: DB_POOL });

if (values.replay) await replayAll(db, routes);
else if (values.reduce) await reduceAll(db);
else await liveRun(pending());
await db.client.$disconnect();

function outPath(): string {
  if (repeat) return `${DATA_DIR}lab-passk.local.jsonl`;
  return values['rerun-stale'] ? `${DATA_DIR}lab-rerun.local.jsonl` : outFile(collection, profile);
}

function planned(): LabJob[] {
  if (repeat) return repeatJobs(criticalJobs(values.agenda), repeat);
  if (values['rerun-stale']) return stale.map(({ fixture }) => fixtureJob(fixture));
  const sample = values.sample === undefined ? undefined : Number(values.sample);
  const plans = {
    configurational: () => planJobs(sample, profile, values.traits),
    adversarial: planChaos,
    behavioral: planBehavior,
    bug_hunt: () => planHunt(values.tactics),
  };
  return values.daily ? today(plans[collection]()) : plans[collection]();
}

/** H-89: today's window of the track. */
function today(all: LabJob[]): LabJob[] {
  const share = dailyShare(trackOf(collection, profile), DAILY_TOTAL);
  return dailyWindow(all, dayNumber(new Date()), share);
}

function pending(): LabJob[] {
  const names = values.personas?.split(',');
  const cells = values.cells?.split(',');
  const done = new Set(records().map((record) => record.id));
  return planned()
    .filter((job) => !names || names.includes(job.evalCase.id))
    .filter((job) => !cells || cells.some((cell) => job.id.includes(cell)))
    .filter((job) => !done.has(job.id));
}

async function liveRun(todo: LabJob[]): Promise<void> {
  const each =
    measuredCost(records()) ??
    plannedCost({
      routes,
      patient: primaryModel(patient, env),
      judge: modelKey(routes[Task.labJudge].primary),
      turns,
    });
  const mode = repeat ? `, pass^${String(repeat)}` : '';
  console.log(`Coleção ${collection}${mode}.`);
  console.log(costLine(`${String(todo.length)} conversas a rodar`, times(each, todo.length)));
  const full = planJobs(undefined, profile).length;
  if (collection === Collection.configurational && !repeat)
    console.log(costLine(`Matriz inteira (${String(full)})`, times(each, full)));
  if (values.estimate) return;
  if (!values.yes && todo.length) console.log('Nada foi chamado. Rode de novo com --yes (pagas).');
  if (values.yes && todo.length) await simulate(todo, each);
  const rerun = values['rerun-stale'] ? rerunLines(stale, records()) : [];
  for (const text of [...reportLines(records()), ...passKLines(records()), ...rerun])
    console.log(text);
}

async function simulate(todo: LabJob[], each: ReturnType<typeof plannedCost>): Promise<void> {
  // The Neurons ceiling is per UTC day across runs, not per run.
  const maxNeurons = Number(values['max-neurons']) - neuronsToday();
  if (maxNeurons <= 0) {
    quotaExit(`--max-neurons já gasto hoje (${String(neuronsToday())} Neurons, dia UTC)`);
    return;
  }
  const { wiring, budget } = liveWiring({
    db,
    env,
    routes,
    patient,
    jev: values.jev,
    maxUsd: Number(values['max-usd']),
    maxNeurons,
    maxGeminiRequests: Number(values['max-gemini-requests']),
  });
  const halt: { reason: string | null; quota: string | null } = { reason: null, quota: null };
  // H-99: the conversation and its judge are held before it starts; one that does not fit now
  // stays pending (lab batch 8 judged none of 4 conversations that started near the ceiling).
  const amount = addCost(each, judgeReserve(wiring.live?.judge, records()));
  await mapPool(todo, CONCURRENCY, async (job) => {
    const refused = halt.quota ?? budget.stopReason(amount);
    if (refused) halt.reason ??= refused;
    if (refused) return;
    const hold = budget.reserve(amount);
    const run = {
      wiring,
      out,
      maxTurns: turns,
      hold,
      stop: () => halt.quota ?? hold.stopReason(ZERO_COST),
    };
    const { record, saved, quota } = await runOne(job, run).finally(hold.release);
    // Out of quota or credit: every next conversation would fail the same way (and cost).
    if (quota) halt.quota ??= quota;
    if (quota) return;
    console.log(verdictLine(record, saved));
    dropFixedStale(job, saved);
  });
  console.log(costLine('Gasto', budget.spent()));
  if (halt.quota) quotaExit(halt.quota);
  else if (halt.reason) console.log(`Parou: ${halt.reason}`);
}

/** Nothing more runs today; the conversations not started stay pending for a resume. */
function quotaExit(reason: string): void {
  console.error(`Parou por cota ou crédito: ${reason}. Conversas não iniciadas ficam para depois.`);
  process.exitCode = 1;
}

/** A stale fixture whose conversation no longer fails: the failure is gone, so is the fixture. */
function dropFixedStale(job: LabJob, saved: string | null): void {
  const old = stale.find(({ fixture }) => fixtureJob(fixture).id === job.id);
  // force: confirmSaved may already have removed it (same path, failure not reproduced).
  if (old && !saved) rmSync(old.path, { force: true });
}
