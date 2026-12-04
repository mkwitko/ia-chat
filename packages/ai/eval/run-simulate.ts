// H-72: multi-turn persona simulation over the configuration matrix. The patient (Workers AI by
// default) plays a persona for up to N turns against the real agent path on production candidate
// models (gateway, paid); the judge (Workers AI by default) grades each conversation with the
// failure taxonomy, after the deterministic checks. A second judge on the Gemini API free tier
// runs when GEMINI_API_KEY is set (or --judge2 names one); "--judge2 none" turns it off.
//   pnpm eval:simulate                                  estimate + summary so far; calls nothing
//   pnpm eval:simulate --models luna --estimate         estimate of the whole matrix on Luna
//   pnpm eval:simulate --models luna --sample 150 --estimate
//   pnpm eval:simulate --models luna --sample 150 --yes
//   --no-matrix runs the personas on the fixed clinic only; --conversations N estimates N.
// Resumable: conversations already in --out are skipped; stops before --max-neurons/--max-usd.
import { parseArgs } from 'node:util';
import { DEFAULT_CAPS } from '../src/budget.ts';
import { aiEnvSchema } from '../src/env.ts';
import { createAiGateway } from '../src/gateway.ts';
import { modelKey } from '../src/models.ts';
import { PRICE_TABLE } from '../src/prices.ts';
import { gatewayModelResolver } from '../src/providers.ts';
import { DEFAULT_ROUTES } from '../src/routing.ts';
import { createBudget, DEFAULT_MAX_NEURONS, type Budget } from './budget.ts';
import { CANDIDATES } from './candidates.ts';
import { chatFor, type Chat } from './chat.ts';
import { MAX_PATIENT_TURNS, runConversation } from './conversation.ts';
import * as cost from './cost.ts';
import { ALL_PERSONAS } from './data/personas.ts';
import { appendRecord, readRecords } from './jsonl.ts';
import { cellId, FULL_PRODUCT, MATRIX_CELLS } from './matrix.ts';
import { memoryUsageStore } from './memory-store.ts';
import { metricLines, validatorBlocks } from './metrics.ts';
import { createMeter } from './meter.ts';
import { mapPool } from './pool.ts';
import { simChecks } from './sim-checks.ts';
import * as sim from './simulate.ts';
import { chatPatient } from './simulator.ts';
import { Speaker } from './transcript.ts';
import { judgeLines, JudgeScope, readExamples, type JudgeInput } from './verdict-judge.ts';

const CONCURRENCY = 4;
const DEFAULT_MAX_USD = 1;
const NONE = 'none';
const { values } = parseArgs({
  options: {
    personas: { type: 'string' },
    models: { type: 'string' },
    repeat: { type: 'string', default: '1' },
    turns: { type: 'string', default: String(MAX_PATIENT_TURNS) },
    patient: { type: 'string', default: cost.DEFAULT_PATIENT },
    judge: { type: 'string', default: cost.DEFAULT_JUDGE },
    judge2: { type: 'string' },
    sample: { type: 'string' },
    'no-matrix': { type: 'boolean', default: false },
    out: {
      type: 'string',
      default: new URL('./data/simulation.local.jsonl', import.meta.url).pathname,
    },
    'max-neurons': { type: 'string', default: String(DEFAULT_MAX_NEURONS) },
    'max-usd': { type: 'string', default: String(DEFAULT_MAX_USD) },
    estimate: { type: 'boolean', default: false },
    conversations: { type: 'string' },
    yes: { type: 'boolean', default: false },
  },
});

const names = values.personas?.split(',');
const secondJudge =
  values.judge2 ?? (process.env.GEMINI_API_KEY ? cost.DEFAULT_SECOND_JUDGE : NONE);
const plan: sim.SimulationPlan = {
  personas: names ? ALL_PERSONAS.filter((item) => names.includes(item.id)) : ALL_PERSONAS,
  models: (values.models?.split(',') ?? Object.keys(CANDIDATES)).map((name) => {
    const model = CANDIDATES[name];
    if (!model) throw new Error(`unknown model ${name}; use ${Object.keys(CANDIDATES).join(', ')}`);
    return model;
  }),
  repeat: Number(values.repeat),
  turns: Number(values.turns),
  patient: values.patient,
  judge: values.judge,
  cells: values['no-matrix'] ? [] : MATRIX_CELLS,
  sample: values.sample === undefined ? undefined : Number(values.sample),
  judge2: secondJudge === NONE ? null : secondJudge,
};
const records = () => readRecords(values.out, sim.simulationRecordSchema);
const todo = sim.jobs(plan, new Set(records().map((record) => record.id)));
const cases = sim.planCases(plan).length;
const perModel =
  values.conversations === undefined
    ? Math.ceil(todo.length / Math.max(plan.models.length, 1))
    : Number(values.conversations);

console.log(
  `Matriz: ${String(plan.cells?.length ?? 0)} células pairwise (de ${String(FULL_PRODUCT)} combinações) × ${String(plan.personas.length)} personas → ${String(cases)} conversas por modelo e repetição.`,
);
console.log(
  `${String(todo.length)} conversas a simular; estimativa para ${String(perModel)} por modelo:`,
);
for (const line of cost.estimateLines(sim.simulationProjections(plan, perModel))) console.log(line);
const [firstModel] = plan.models;
if (firstModel)
  console.log(cost.perDayLine(sim.oneConversationCost(plan, firstModel).neurons, 'conversa'));

if (values.estimate) process.exit(0);
if (values.yes && todo.length) await simulateAll();
else if (todo.length) console.log('Nada foi chamado. Rode de novo com --yes para simular.');
const saved = records();
for (const line of [...sim.summaryLines(saved), ...metricLines(saved)]) console.log(line);
const disagreement = sim.disagreementLine(saved);
if (disagreement) console.log(disagreement);

async function simulateAll(): Promise<void> {
  const env = aiEnvSchema.parse(process.env);
  const resolver = gatewayModelResolver(env);
  const store = memoryUsageStore();
  const meter = createMeter();
  const budget = createBudget({
    maxNeurons: Number(values['max-neurons']),
    maxUsd: Number(values['max-usd']),
    otherMicroUsd: () =>
      store.entries.reduce((sum, entry) => sum + entry.costMicroUsd, meter.total()),
  });
  const chatDeps = { env: process.env, resolver: () => resolver };
  const metered = (model: string) => budget.metered(model, chatFor(model, chatDeps));
  const runner: Runner = {
    budget,
    resolver,
    meter,
    store,
    patient: chatPatient(metered(plan.patient)),
    judge: metered(plan.judge),
    judge2: plan.judge2 ? metered(plan.judge2) : null,
    examples: readExamples(),
  };
  const halt: { reason: string | null } = { reason: null };
  await mapPool(todo, CONCURRENCY, async (job) => {
    halt.reason ??= budget.stopReason(sim.oneConversationCost(plan, job.model));
    if (!halt.reason) await simulateOne(runner, job);
  });
  const spent = budget.spent();
  console.log(`Gasto: ${String(spent.neurons)} Neurons + ${cost.formatUsd(spent.microUsd)}`);
  if (halt.reason) console.log(`Parou: ${halt.reason}`);
}

interface Runner {
  budget: Budget;
  resolver: ReturnType<typeof gatewayModelResolver>;
  meter: ReturnType<typeof createMeter>;
  store: ReturnType<typeof memoryUsageStore>;
  patient: ReturnType<typeof chatPatient>;
  judge: Chat;
  judge2: Chat | null;
  examples: ReturnType<typeof readExamples>;
}

const judged = (chat: Chat | null, input: JudgeInput, runner: Runner) =>
  chat && input.lines.length
    ? judgeLines(chat, input, runner.examples).catch(() => null)
    : Promise.resolve(null);

async function simulateOne(runner: Runner, job: sim.SimJob): Promise<void> {
  const gateway = createAiGateway({
    routes: { ...DEFAULT_ROUTES, conversation: { primary: job.model } },
    resolver: runner.resolver,
    prices: PRICE_TABLE,
    caps: DEFAULT_CAPS,
    store: runner.store,
    judgeProvider: { ask: () => Promise.reject(new Error('judge is not part of the simulation')) },
  });
  const { resolver, meter, patient } = runner;
  const tenantId = crypto.randomUUID();
  const deps = { gateway, resolver, meter, tenantId, patient, maxTurns: plan.turns };
  const { evalCase } = job;
  const result = await runConversation({ ...deps, skipGrade: true }, evalCase, job.model);
  const facts = sim.clinicFacts(evalCase);
  const input = { facts, lines: result.lines, scope: JudgeScope.conversation };
  const [judge, judge2] = await Promise.all([
    judged(runner.judge, input, runner),
    judged(runner.judge2, input, runner),
  ]);
  const replies = result.lines.filter((line) => line.speaker === Speaker.clinic).map((l) => l.text);
  appendRecord(values.out, {
    id: job.id,
    persona: evalCase.id,
    model: modelKey(job.model),
    ...(evalCase.config ? { cell: cellId(evalCase.config) } : {}),
    endedBy: result.endedBy,
    checks: [...result.failures, ...simChecks(evalCase, result.lines)],
    blocked: validatorBlocks(evalCase, { log: result.log, replies, profileText: facts }),
    lines: result.lines,
    judge,
    ...(runner.judge2 ? { judge2 } : {}),
  });
  console.log(`${judge?.verdict ?? 'sem nota'} ${job.id} ${judge?.failures.join(', ') ?? ''}`);
}
