// FID-05 (H-147): one command for the fidelity reference.
//   pnpm eval:fidelity                                  offline, zero cost: tapes, records, gates
//   pnpm eval:fidelity --baseline data/fidelity-tapes.local.jsonl     compare with an earlier run
//   pnpm eval:fidelity --live --models openai/gpt-6-luna,anthropic/claude-haiku-5.5 --repeat 3
//     --yes --max-usd 5                               paid: only with the owner's approval
//   --free     assistant and judge on the Groq free tier, no Jev: a zero-cost smoke test
//   --no-bias  skip the judge-bias pairs (H-148)
//   --limit N  only the first N scenarios of the battery
//   --only a,b only these scenario ids (the estimate counts only them)
// Without --yes nothing is called: the live estimate is printed and the offline report runs.
// Tapes are written to data/fidelity-tapes.local.jsonl; live records appended to --out.
import { DEFAULT_MAX_NEURONS, readRecords } from '@app/ai/lab';
import { aiEnvSchema, modelKey, Task } from '@app/ai';
import { createDb } from '@app/db';
import { mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import * as z from 'zod';
import { labRoutes, useFreeTier } from '../free.ts';
import { readGold } from '../gold-set.ts';
import { LAB_DB_ENV, labDatabaseUrl, scrubRealAdapters } from '../guard.ts';
import { replayAll } from '../offline.ts';
import { fidelityRecordSchema, RunSource } from '../record.ts';
import { readFixtures } from '../fixtures.ts';
import { promptChars } from '../review-judge.ts';
import { BATTERY, tapeRecords, type RunContext } from './battery.ts';
import { perturbedPairs } from './bias.ts';
import { liveRunner } from './live.ts';
import { evalFidelity } from './main.ts';
import { knowledgeVersion, rulesVersion } from './versions.ts';
import { promptVersion } from '../version.ts';

const DATA_DIR = new URL('../data/', import.meta.url).pathname;
const TAPES_OUT = `${DATA_DIR}fidelity-tapes.local.jsonl`;
const LIVE_OUT = `${DATA_DIR}fidelity.local.jsonl`;
const TAPE_MODEL = 'tape';
const DEFAULT_REPEAT = 3;
const DEFAULT_MAX_USD = 5;
const LIST = ',';
const DB_POOL = 4;
const NEW_LINE = '\n';

const { values } = parseArgs({
  options: {
    live: { type: 'boolean', default: false },
    free: { type: 'boolean', default: false },
    'no-bias': { type: 'boolean', default: false },
    limit: { type: 'string' },
    only: { type: 'string' },
    yes: { type: 'boolean', default: false },
    models: { type: 'string' },
    repeat: { type: 'string', default: String(DEFAULT_REPEAT) },
    'max-usd': { type: 'string', default: String(DEFAULT_MAX_USD) },
    'max-neurons': { type: 'string', default: String(DEFAULT_MAX_NEURONS) },
    baseline: { type: 'string' },
    out: { type: 'string', default: LIVE_OUT },
  },
});

const env = { ...process.env };
scrubRealAdapters(process.env);
if (values.free) useFreeTier(env);
const routes = labRoutes(aiEnvSchema.parse(env));
const db = env[LAB_DB_ENV] ? createDb(labDatabaseUrl(env), { max: DB_POOL }) : null;
const gold = readGold();
const pairs = values['no-bias'] ? [] : perturbedPairs(gold);
const models = values.models?.split(LIST) ?? [modelKey(routes[Task.conversation].primary)];
const versions = { rulesVersion: rulesVersion(), knowledgeVersion: knowledgeVersion() };
const context = (model: string, repeat: number): RunContext => ({
  model,
  promptVersion: promptVersion(routes),
  ...versions,
  repeat,
  k: 1,
});
const only = values.only?.split(LIST);
const limit = values.limit ? Number(values.limit) : undefined;
const selected = (only ? BATTERY.filter((item) => only.includes(item.scenario.id)) : BATTERY).slice(
  0,
  limit,
);
if (only && selected.length !== only.length)
  throw new Error(`--only: unknown scenario id in ${values.only ?? ''}`);
const records = (file: string) => readRecords(file, fidelityRecordSchema);

const code = await evalFidelity(
  {
    live: values.live,
    yes: values.yes,
    models,
    repeat: z.coerce.number().int().positive().parse(values.repeat),
    maxUsd: Number(values['max-usd']),
    baseline: values.baseline ? records(values.baseline) : null,
    saved: records(values.out).filter((record) => record.source === RunSource.live),
  },
  {
    print: (line) => {
      console.log(line);
    },
    tapes: db ? () => offline(db) : null,
    gold,
    plan: {
      scenarios: selected.map((item) => item.scenario),
      judgeModel: modelKey(routes[Task.labJudge].primary),
      pairs,
      chars: promptChars(),
    },
    live: (options) => {
      if (!db) throw new Error(`${LAB_DB_ENV} is not set (scripts/lab-db.sh)`);
      const deps = { db, env, routes, pairs, context, out: values.out, battery: selected };
      return liveRunner({ ...deps, maxNeurons: Number(values['max-neurons']) })(options);
    },
  },
);
await db?.client.$disconnect();
process.exitCode = code || process.exitCode;

/** The tape battery (written for a later --baseline) and the saved fixtures replayed. */
async function offline(lab: NonNullable<typeof db>) {
  const tapes = await tapeRecords(lab, context(TAPE_MODEL, 1));
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(TAPES_OUT, tapes.map((record) => JSON.stringify(record)).join(NEW_LINE) + NEW_LINE);
  console.log(`Fixtures gravadas: ${String(readFixtures().length)}.`);
  if (readFixtures().length) await replayAll(lab, routes);
  return tapes;
}
