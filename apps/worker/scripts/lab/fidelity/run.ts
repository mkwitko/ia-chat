// FID-05 (H-147): one command for the fidelity reference.
//   pnpm eval:fidelity                                  offline, zero cost: tapes, records, gates
//   pnpm eval:fidelity --baseline data/fidelity-tapes.local.jsonl     compare with an earlier run
//   pnpm eval:fidelity --live --models openai/gpt-6-luna,anthropic/claude-haiku-5.5 --repeat 3
//     --yes --max-usd 5                               paid: only with the owner's approval
//   --free     assistant and judge on the Groq free tier, no Jev: a zero-cost smoke test
//   --free-gemini  same on the Gemini API free tier (GEMINI_API_KEY), paced; implies --live --yes;
//              stops before the daily cap and resumes from --out (H-195)
//   --no-bias  skip the judge-bias pairs (H-148)
//   --limit N  only the first N scenarios of the battery
//   --only a,b only these scenario ids (the estimate counts only them)
//   --changed <git-ref>  only the scenarios the diff against <ref> can affect (H-174): picked by
//              tags, every critical one with a tag in common, the whole battery when a changed
//              path cannot be classified or routing, model or prompt changed; prints why
//   --affected same as --changed origin/main
// Without --yes nothing is called: the live estimate is printed and the offline report runs.
// Tapes are written to data/fidelity-tapes.local.jsonl; live records appended to --out.
import { DEFAULT_MAX_NEURONS, readRecords } from '@app/ai/lab';
import { aiEnvSchema, modelKey, Task } from '@app/ai';
import { createDb } from '@app/db';
import { mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import * as z from 'zod';
import { labRoutes, useFreeTier, useGeminiFree } from '../free.ts';
import { readGold } from '../gold-set.ts';
import { LAB_DB_ENV, labDatabaseUrl, scrubRealAdapters } from '../guard.ts';
import { replayAll } from '../offline.ts';
import { freeGeminiLines } from '../gemini-free.ts';
import { fidelityRecordSchema, RunSource } from '../record.ts';
import { readFixtures } from '../fixtures.ts';
import { promptChars } from '../review-judge.ts';
import { BATTERY, tapeRecords, type RunContext } from './battery.ts';
import { perturbedPairs } from './bias.ts';
import { changedPaths } from './changed-paths.ts';
import { liveRunner } from './live.ts';
import { selectByImpact } from './selection.ts';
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
const DEFAULT_REF = 'origin/main';

const { values } = parseArgs({
  options: {
    live: { type: 'boolean', default: false },
    free: { type: 'boolean', default: false },
    'free-gemini': { type: 'boolean', default: false },
    'no-bias': { type: 'boolean', default: false },
    limit: { type: 'string' },
    only: { type: 'string' },
    changed: { type: 'string' },
    affected: { type: 'boolean', default: false },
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
if (values.free && values['free-gemini']) throw new Error('--free and --free-gemini are exclusive');
if (values.free) useFreeTier(env);
const geminiFree = values['free-gemini'] ? useGeminiFree(env) : undefined;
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
const ref = values.changed ?? (values.affected ? DEFAULT_REF : undefined);
if (ref && only) throw new Error('--only and --changed/--affected are exclusive');
if (only?.some((id) => !BATTERY.some((item) => item.scenario.id === id)))
  throw new Error(`--only: unknown scenario id in ${values.only ?? ''}`);
const impact = ref ? selectByImpact(BATTERY, changedPaths(ref)) : null;
const chosen =
  impact?.selected ?? (only ? BATTERY.filter((item) => only.includes(item.scenario.id)) : BATTERY);
const selected = chosen.slice(0, limit);
const records = (file: string) => readRecords(file, fidelityRecordSchema);

const code = await evalFidelity(
  {
    live: values.live || Boolean(geminiFree),
    yes: values.yes || Boolean(geminiFree),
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
    selection: impact?.lines ?? [],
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
      const deps = {
        ...{ db, env, routes, pairs, context, out: values.out, battery: selected },
        free: geminiFree,
        print: (line: string) => {
          console.log(line);
        },
      };
      return liveRunner({ ...deps, maxNeurons: Number(values['max-neurons']) })(options);
    },
  },
);
if (geminiFree) for (const line of freeGeminiLines(geminiFree)) console.log(line);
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
