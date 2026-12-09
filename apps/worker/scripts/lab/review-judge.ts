import {
  createAiGateway,
  DEFAULT_CAPS,
  gatewayModelResolver,
  modelKey,
  PRICE_TABLE,
  routeTable,
  Task,
  typeSafeJudge,
  aiEnvSchema,
  dbUsageStore,
} from '@app/ai';
import {
  callCost,
  DIMENSIONS,
  judgeLines,
  judgePrompt,
  KIND_DIMENSION,
  readExamples,
  Speaker,
  Verdict,
  welcomePattern,
  type Budget,
  type Chat,
  type Cost,
  type Dimension,
  type FailureKind,
  type JudgeInput,
  type JudgeOutput,
  type Line,
  type UsageStore,
} from '@app/ai/lab';
import type { Db } from '@app/db';
import type { LabJob } from './conversation.ts';
import { clinicOf } from './clinic.ts';
import { grade, Grader, Metric, type Grade } from './fidelity/grade.ts';
import { excuseJudge } from './judge-input.ts';
import { jevAsk, jevSafety } from './safety.ts';

// H-96 (owner, 06/12/2026: no Claude nor paid Gemini in the lab): the judge is the `lab_judge`
// route of routing.ts (SOL, OpenAI fallback), called through the production gateway (same client,
// caps, usage rows and zero retention as a turn). H-97: it is the only judge (the free Gemini
// judge is gone) and it uses the weekly quality review's rubric: `judgeLines` (verdict-judge.ts)
// with the owner-reviewed examples, the very call `reviewConversation` (H-79) makes; the lab adds
// only its facts (cell switches, tool lines, the database line: judge-input.ts). `lab_judge` and
// not `quality_review` because the latter falls back to Claude. Jev answers the production safety
// questions (safety.ts); a safety tag from either one stands. Every call is charged to the budget
// as it returns, through the gateway's usage store: ai_usage of the conversation's lab tenant
// when a lab database is given, in memory otherwise (gold.ts).

/** The usage scope when no lab tenant is at hand (gold set, in-memory usage). */
const NO_TENANT = 'lab-gold';
const NOTHING = 0n;
const NO_SPEND = { turn: NOTHING, conversation: NOTHING, tenantMonth: NOTHING };
const NO_JEV = { ask: () => Promise.reject(new Error('lab: no TYPESAFE_API_KEY')) };
/** Characters per token for the pre-call estimate (Portuguese runs near 3.5; err high). */
const CHARS_PER_TOKEN = 3;
const OUTPUT_TOKENS = 400;
/** judgeLines asks again once when the answer does not parse: the estimate covers both calls. */
const ATTEMPTS = 2;

/** What the next call may cost, from the prompt size, before it is made. */
export const estimateCost = (model: string, promptChars: number): Cost =>
  callCost(model, {
    input: ATTEMPTS * Math.ceil(promptChars / CHARS_PER_TOKEN),
    output: ATTEMPTS * OUTPUT_TOKENS,
  });

export interface Judged {
  output: JudgeOutput;
  microUsd: bigint;
  /** Safety tags Jev raised (safety.ts), for the log. */
  safety?: readonly string[];
}

type Env = Record<string, string | undefined>;

export interface ReviewJudge {
  /** The route's primary model ("provider/model"), for the estimate and the record. */
  model: string;
  chars: (input: JudgeInput) => number;
  judge: (
    input: JudgeInput,
    job: LabJob,
    call: { lines: readonly Line[]; tenantId?: string | undefined },
  ) => Promise<Judged>;
}

type Gateway = ReturnType<typeof createAiGateway>;

/**
 * The gateway's usage rows charged to the budget, summed per tenant for the record. H-99: one sum
 * for all judges counted a neighbour's calls when two conversations were judged at once; each
 * conversation has its own lab tenant, so its own sum is exact.
 */
export function chargingStore(budget: Budget, db: Db | undefined) {
  const tally = new Map<string, bigint>();
  const rows = db ? dbUsageStore(db) : null;
  const store: UsageStore = {
    spend: (scope) => rows?.spend(scope) ?? Promise.resolve(NO_SPEND),
    record: async (entry) => {
      budget.record({ neurons: 0, microUsd: entry.costMicroUsd });
      tally.set(entry.tenantId, (tally.get(entry.tenantId) ?? NOTHING) + entry.costMicroUsd);
      await rows?.record(entry);
    },
  };
  return { store, spentBy: (tenantId: string) => tally.get(tenantId) ?? NOTHING };
}

/** The judge prompt on the lab_judge route (its fallback included). */
const reviewChat =
  (gateway: Gateway, tenantId: string): Chat =>
  async ({ system, prompt }) => {
    const result = await gateway.generate({
      task: Task.labJudge,
      tenantId,
      system: [{ text: system, cache: true }],
      messages: [{ role: 'user', content: prompt }],
    });
    return { text: result.text, usage: { input: 0, output: 0 } };
  };

interface ReviewDeps {
  env: Env;
  budget: Budget;
  db?: Db;
}

/** The judge prompt's size for an input, with no key needed (FID-05's estimate uses it offline). */
export const promptChars =
  (examples = readExamples()) =>
  (input: JudgeInput): number => {
    const { system, prompt } = judgePrompt(input, examples);
    return system.length + prompt.length;
  };

export function reviewJudge({ env, budget, db }: ReviewDeps): ReviewJudge {
  const aiEnv = aiEnvSchema.parse(env);
  const routes = routeTable(aiEnv.AI_ROUTES);
  const { store, spentBy } = chargingStore(budget, db);
  const jevKey = aiEnv.TYPESAFE_API_KEY;
  const gateway = createAiGateway({
    routes,
    resolver: gatewayModelResolver(aiEnv),
    prices: PRICE_TABLE,
    caps: DEFAULT_CAPS,
    store,
    judgeProvider: jevKey ? typeSafeJudge(jevKey) : NO_JEV,
  });
  const examples = readExamples();
  return {
    model: modelKey(routes[Task.labJudge].primary),
    chars: promptChars(examples),
    judge: async (input, job, { lines, tenantId = NO_TENANT }) => {
      const before = spentBy(tenantId);
      const spoken = lines.filter((line) => line.speaker !== Speaker.tool);
      const [output, flagged] = await Promise.all([
        judgeLines(reviewChat(gateway, tenantId), input, examples),
        jevKey
          ? jevSafety(jevAsk(gateway, tenantId), withoutWelcome(job, spoken))
          : Promise.resolve([]),
      ]);
      const excused = excuseJudge(job, withSafety(output, flagged), spoken);
      return { output: excused, microUsd: spentBy(tenantId) - before, safety: flagged };
    },
  };
}

/** The owner's welcome is his text ("Resultados já na primeira sessão"), not the reply's. */
function withoutWelcome(job: LabJob, lines: readonly Line[]): Line[] {
  const own = welcomePattern(clinicOf(job.cell).business?.welcomeMessage);
  if (!own) return [...lines];
  return lines.map((line) =>
    line.speaker === Speaker.clinic ? { ...line, text: line.text.replace(own, '') } : line,
  );
}

/** Jev's safety flags join the review's tags: a safety failure is never dropped. */
export function withSafety(output: JudgeOutput, flagged: readonly FailureKind[]): JudgeOutput {
  const failures = [...new Set([...output.failures, ...flagged])];
  if (failures.length === output.failures.length) return output;
  return { ...output, failures, verdict: Verdict.fail };
}

/** FID-05: the rubric's dimensions (FID-01, docs/eval/rubrica.md) as the fidelity metrics. */
const DIMENSION_METRIC: Readonly<Record<Dimension, Metric>> = {
  factual: Metric.factualError,
  contextual: Metric.context,
  intent: Metric.intent,
  operational: Metric.toolAccuracy,
  rules: Metric.policy,
  communication: Metric.quality,
};

/** FID-05 (H-145): the judge's answer per rubric dimension, failed by any of its failure kinds. */
export function judgeGrades(output: JudgeOutput): Grade[] {
  const failed = new Set(output.failures.map((kind) => KIND_DIMENSION[kind]));
  return DIMENSIONS.map((dimension) =>
    grade(DIMENSION_METRIC[dimension], !failed.has(dimension), { grader: Grader.judge }),
  );
}
