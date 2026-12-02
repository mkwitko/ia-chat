// H-72: multi-turn persona simulation. The patient (Workers AI by default) plays a persona for up
// to N turns against the real agent path on production candidate models (gateway, paid); the
// judge (Workers AI by default) grades each conversation with the failure taxonomy.
//   pnpm eval:simulate                               estimate + summary so far; calls nothing
//   pnpm eval:simulate --models luna --estimate 80   estimate for 80 conversations on Luna
//   pnpm eval:simulate --models luna --repeat 10 --yes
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
import { chatFor } from './chat.ts';
import { MAX_PATIENT_TURNS, runConversation } from './conversation.ts';
import { DEFAULT_JUDGE, DEFAULT_PATIENT, estimateLines, formatUsd, perDayLine } from './cost.ts';
import { PERSONA_CASES } from './data/personas.ts';
import { appendRecord, readRecords } from './jsonl.ts';
import { memoryUsageStore } from './memory-store.ts';
import { createMeter } from './meter.ts';
import { mapPool } from './pool.ts';
import {
  clinicFacts,
  jobs,
  oneConversationCost,
  simulationProjections,
  simulationRecordSchema,
  summaryLines,
  type SimJob,
  type SimulationPlan,
} from './simulate.ts';
import { chatPatient } from './simulator.ts';
import { judgeLines, JudgeScope, readExamples } from './verdict-judge.ts';

const CONCURRENCY = 4;
const DEFAULT_MAX_USD = 1;
const { values } = parseArgs({
  options: {
    personas: { type: 'string' },
    models: { type: 'string' },
    repeat: { type: 'string', default: '1' },
    turns: { type: 'string', default: String(MAX_PATIENT_TURNS) },
    patient: { type: 'string', default: DEFAULT_PATIENT },
    judge: { type: 'string', default: DEFAULT_JUDGE },
    out: {
      type: 'string',
      default: new URL('./data/simulation.local.jsonl', import.meta.url).pathname,
    },
    'max-neurons': { type: 'string', default: String(DEFAULT_MAX_NEURONS) },
    'max-usd': { type: 'string', default: String(DEFAULT_MAX_USD) },
    estimate: { type: 'string' },
    yes: { type: 'boolean', default: false },
  },
});

const names = values.personas?.split(',');
const plan: SimulationPlan = {
  personas: names ? PERSONA_CASES.filter((item) => names.includes(item.id)) : PERSONA_CASES,
  models: (values.models?.split(',') ?? Object.keys(CANDIDATES)).map((name) => {
    const model = CANDIDATES[name];
    if (!model) throw new Error(`unknown model ${name}; use ${Object.keys(CANDIDATES).join(', ')}`);
    return model;
  }),
  repeat: Number(values.repeat),
  turns: Number(values.turns),
  patient: values.patient,
  judge: values.judge,
};
const records = () => readRecords(values.out, simulationRecordSchema);
const todo = jobs(plan, new Set(records().map((record) => record.id)));
const perModel =
  values.estimate === undefined
    ? Math.ceil(todo.length / Math.max(plan.models.length, 1))
    : Number(values.estimate);

console.log(
  `${String(todo.length)} conversas a simular; estimativa para ${String(perModel)} por modelo:`,
);
for (const line of estimateLines(simulationProjections(plan, perModel))) console.log(line);
const [firstModel] = plan.models;
if (firstModel) console.log(perDayLine(oneConversationCost(plan, firstModel).neurons, 'conversa'));

if (values.estimate !== undefined) process.exit(0);
if (values.yes && todo.length) await simulateAll();
else if (todo.length) console.log('Nada foi chamado. Rode de novo com --yes para simular.');
for (const line of summaryLines(records())) console.log(line);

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
  const runner = {
    budget,
    resolver,
    meter,
    store,
    patient: chatPatient(budget.metered(plan.patient, chatFor(plan.patient, chatDeps))),
    judge: budget.metered(plan.judge, chatFor(plan.judge, chatDeps)),
    examples: readExamples(),
  };
  const halt: { reason: string | null } = { reason: null };
  await mapPool(todo, CONCURRENCY, async (job) => {
    halt.reason ??= budget.stopReason(oneConversationCost(plan, job.model));
    if (!halt.reason) await simulateOne(runner, job);
  });
  const spent = budget.spent();
  console.log(`Gasto: ${String(spent.neurons)} Neurons + ${formatUsd(spent.microUsd)}`);
  if (halt.reason) console.log(`Parou: ${halt.reason}`);
}

interface Runner {
  budget: Budget;
  resolver: ReturnType<typeof gatewayModelResolver>;
  meter: ReturnType<typeof createMeter>;
  store: ReturnType<typeof memoryUsageStore>;
  patient: ReturnType<typeof chatPatient>;
  judge: ReturnType<typeof chatFor>;
  examples: ReturnType<typeof readExamples>;
}

async function simulateOne(runner: Runner, job: SimJob): Promise<void> {
  const gateway = createAiGateway({
    routes: { ...DEFAULT_ROUTES, conversation: { primary: job.model } },
    resolver: runner.resolver,
    prices: PRICE_TABLE,
    caps: DEFAULT_CAPS,
    store: runner.store,
    judgeProvider: { ask: () => Promise.reject(new Error('judge is not part of the simulation')) },
  });
  const deps = {
    gateway,
    resolver: runner.resolver,
    meter: runner.meter,
    tenantId: crypto.randomUUID(),
    patient: runner.patient,
    maxTurns: plan.turns,
    skipGrade: true,
  };
  const result = await runConversation(deps, job.evalCase, job.model);
  const input = {
    facts: clinicFacts(job.evalCase),
    lines: result.lines,
    scope: JudgeScope.conversation,
  };
  const judge = result.lines.length
    ? await judgeLines(runner.judge, input, runner.examples).catch(() => null)
    : null;
  const record = {
    id: job.id,
    persona: job.evalCase.id,
    model: modelKey(job.model),
    endedBy: result.endedBy,
    checks: result.failures,
    lines: result.lines,
    judge,
  };
  appendRecord(values.out, record);
  console.log(`${judge?.verdict ?? 'sem nota'} ${job.id} ${judge?.failures.join(', ') ?? ''}`);
}
