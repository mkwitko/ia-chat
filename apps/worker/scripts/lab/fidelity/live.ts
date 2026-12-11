import { aiEnvSchema, Provider, typeSafeJudge, type ModelRef } from '@app/ai';
import {
  appendRecord,
  readRecords,
  createBudget,
  ZERO_COST,
  type Budget,
  type JudgeInput,
  type RouteTable,
} from '@app/ai/lab';
import type { Db } from '@app/db';
import * as z from 'zod';
import { labResolver } from '../free.ts';
import { run as geminiRun, stopReason, type FreeLimits } from '../gemini-free.ts';
import { geminiRequestsToday } from '../quota.ts';
import { judgeInput } from '../judge-input.ts';
import { fidelityRecordSchema, RunSource, type FidelityRecord } from '../record.ts';
import { allJobs, jobOf } from '../recorded.ts';
import { estimateCost, judgeGrades, reviewJudge, type ReviewJudge } from '../review-judge.ts';
import { scenarioJob } from '../scenario/seed.ts';
import type { LabWiring } from '../wiring.ts';
import type { EvalScenario } from '../scenario/schema.ts';
import { BATTERY, recordId, runAndGrade, type RunContext } from './battery.ts';
import type { BiasPair } from './bias.ts';
import { blockedLines, saveFailure } from './failure-log.ts';
import { saveTranscript } from './transcript.ts';
import type { FidelityOptions, LiveResult } from './main.ts';

// FID-05 (H-147): the authorized live run, only behind `--live --yes` and the estimate. Same
// scenarios, tools, k and configuration for every candidate: each model is the conversation route
// alone (no fallback, so a failure is the model's), the judge is `lab_judge` plus Jev, every call
// is charged to one budget capped by --max-usd and --max-neurons. Each record is appended as it
// finishes, so a stop keeps what ran.

const QUOTA_STOP = 'cota diária do Gemini esgotada';
const MODEL_SEPARATOR = '/';
const NO_PATIENT = {
  model: 'none',
  chat: () => Promise.reject(new Error('a scenario scripts the patient')),
};
const modelRefSchema = z.object({ provider: z.enum(Provider), model: z.string().min(1) });

export function modelRef(key: string): ModelRef {
  const at = key.indexOf(MODEL_SEPARATOR);
  return modelRefSchema.parse({ provider: key.slice(0, at), model: key.slice(at + 1) });
}

export interface LiveDeps {
  db: Db;
  env: Record<string, string | undefined>;
  routes: RouteTable;
  maxNeurons: number;
  out: string;
  pairs: readonly BiasPair[];
  /** Only the first N scenarios of the battery (the free smoke test). */
  /** The scenarios to run (the whole battery, or the --only and --limit selection). */
  battery: typeof BATTERY;
  context: (model: string, repeat: number) => RunContext;
  /** H-195, `--free-gemini`: the daily cap, and the run resumes from `out`. */
  free?: FreeLimits | undefined;
  print?: (line: string) => void;
}

interface Live {
  deps: LiveDeps;
  budget: Budget;
  judge: ReviewJudge;
  wiringOf: (model: string) => LabWiring;
  /** Records already in `out` (resumed runs skip them) and why the run stopped early. */
  done: Set<string>;
  stopped: string | null;
}

export function liveRunner(deps: LiveDeps) {
  return async (
    options: Pick<FidelityOptions, 'models' | 'repeat' | 'maxUsd'>,
  ): Promise<LiveResult> => {
    const budget = createBudget({ maxUsd: options.maxUsd, maxNeurons: deps.maxNeurons });
    const aiEnv = aiEnvSchema.parse(deps.env);
    const resolver = labResolver(aiEnv);
    const jev = aiEnv.TYPESAFE_API_KEY ? typeSafeJudge(aiEnv.TYPESAFE_API_KEY) : null;
    const judge = reviewJudge({ env: deps.env, budget, db: deps.db });
    const wiringOf = (model: string): LabWiring => ({
      db: deps.db,
      routes: { ...deps.routes, conversation: { primary: modelRef(model) } },
      jev: jev !== null,
      live: { resolver, jev, patient: NO_PATIENT, judge, budget },
    });
    const done = new Set(
      deps.free ? readRecords(deps.out, fidelityRecordSchema).map((r) => r.id) : [],
    );
    const live: Live = { deps, budget, judge, wiringOf, done, stopped: null };
    const records: FidelityRecord[] = [];
    for (const model of options.models)
      for (let repeat = 1; repeat <= options.repeat && !live.stopped; repeat += 1)
        records.push(...(await modelRound(live, { model, repeat, k: options.repeat })));
    if (live.stopped)
      deps.print?.(`Parou antes do fim: ${live.stopped}. Rode o mesmo comando para continuar.`);
    return { records, bias: live.stopped ? [] : await judgeBias(live) };
  };
}

async function modelRound(
  live: Live,
  { model, repeat, k }: { model: string; repeat: number; k: number },
): Promise<FidelityRecord[]> {
  const { deps } = live;
  const records: FidelityRecord[] = [];
  for (const { scenario } of deps.battery) {
    if (live.budget.stopReason(ZERO_COST)) break;
    if (live.done.has(recordId({ scenario: scenario.id, source: RunSource.live, model, repeat })))
      continue;
    if (dailyCapReached(live)) break;
    const full = await runOne(live, scenario, { model, repeat, k });
    if (!full) break;
    records.push(full);
  }
  return records;
}

/** Under `--free-gemini`, stops before the daily cap (the next run resumes). */
function dailyCapReached(live: Live): boolean {
  live.stopped = live.deps.free ? stopReason(geminiRequestsToday(), live.deps.free) : null;
  return live.stopped !== null;
}

/** One scenario, run and judged; null when the Gemini daily quota ended it (not recorded). */
async function runOne(
  live: Live,
  scenario: EvalScenario,
  { model, repeat, k }: { model: string; repeat: number; k: number },
): Promise<FidelityRecord | null> {
  const { deps } = live;
  const graded = {
    source: RunSource.live,
    expectedPass: true,
    context: { ...deps.context(model, repeat), k },
  };
  const source = { wiring: live.wiringOf(model) };
  const { record, run } = await runAndGrade(deps.db, scenario, { source, graded });
  if (saveFailure({ record, run })) blockedLines(run).forEach((line) => deps.print?.(line));
  const job = scenarioJob(scenario);
  const input = await judgeInput(deps.db, { job, run: run.conversation });
  // Over the ceiling the run stays unjudged: its judge metrics are "não medido".
  const judged = fits(live, input)
    ? await live.judge.judge(input, job, {
        lines: run.conversation.lines,
        tenantId: run.conversation.seeded.tenantId,
      })
    : null;
  if (deps.free && geminiRun.quotaHit) {
    // A run that met the daily quota proves nothing: not recorded, resumed tomorrow.
    live.stopped = QUOTA_STOP;
    return null;
  }
  const microUsd = BigInt(record.run.microUsd) + (judged?.microUsd ?? ZERO_COST.microUsd);
  const full: FidelityRecord = {
    ...record,
    grades: [...record.grades, ...(judged ? judgeGrades(judged.output) : [])],
    run: { ...record.run, microUsd: String(microUsd) },
  };
  saveTranscript(deps.out, { record: full, run, input });
  appendRecord(deps.out, full);
  return full;
}

const fits = ({ budget, judge }: Live, input: JudgeInput) =>
  budget.stopReason(estimateCost(judge.model, judge.chars(input))) === null;

/** H-148: each perturbed pair judged on both sides; a different verdict is a flip. */
async function judgeBias(live: Live): Promise<LiveResult['bias']> {
  const jobs = allJobs();
  const results: LiveResult['bias'] = [];
  for (const pair of live.deps.pairs) {
    const job = jobOf(jobs, pair.id);
    if (!job || !fits(live, pair.original) || !fits(live, pair.perturbed)) continue;
    const verdictOf = async (input: JudgeInput) =>
      (await live.judge.judge(input, job, { lines: input.lines })).output.verdict;
    const [before, after] = [await verdictOf(pair.original), await verdictOf(pair.perturbed)];
    results.push({ perturbation: pair.perturbation, flipped: before !== after });
  }
  return results;
}
