// H-85: what the real-pipeline lab (apps/worker/scripts/lab) reuses from the battery: the
// pairwise matrix, the personas and the fictitious clinic, the free-tier patient and judge, and
// the cost and budget helpers. One entry point, so the worker never reaches into eval files.

export { createBudget, DEFAULT_MAX_NEURONS, type Budget, type Hold } from './budget.ts';
export { Category, Group, groupOf, type EvalCase } from './case.ts';
export { chatFor, type Chat } from './chat.ts';
export { EndReason, MAX_PATIENT_TURNS } from './conversation.ts';
export {
  addCost,
  callCost,
  DEFAULT_JUDGE,
  DEFAULT_PATIENT,
  estimateLines,
  formatUsd,
  GEMINI_FREE_REQUESTS_PER_DAY,
  perDayLine,
  ZERO_COST,
  type Cost,
  type Projection,
} from './cost.ts';
export { BUSY, CLINIC, HOURS, MIN_CANCEL_HOURS, NOW, SERVICES, TIME_ZONE } from './data/clinic.ts';
export { DEPOSIT, GOOGLE_BUSY } from './data/matrix-data.ts';
export { ALL_PERSONAS } from './data/personas.ts';
export { formatCents, parseStart } from './format.ts';
export { appendRecord, readRecords } from './jsonl.ts';
export {
  Autonomy,
  cellExamples,
  cellPlaybook,
  cellTone,
  isOn,
  MATRIX,
  PriceRule,
  simConfigSchema,
  Toggle,
  type SimConfig,
} from './matrix.ts';
export { crossSample, pairwise } from './pairwise.ts';
export { mapPool } from './pool.ts';
export { simChecks, welcomePattern } from './sim-checks.ts';
export { clinicFacts, TOKENS } from './simulate.ts';
export { chatPatient } from './simulator.ts';
export {
  Dimension,
  DIMENSION_TEXT,
  dimensionSchema,
  DIMENSIONS,
  FailureKind,
  failureKindSchema,
  KIND_DIMENSION,
  Verdict,
} from './taxonomy.ts';
export { Speaker, type Line } from './transcript.ts';
export {
  judgeLines,
  judgePrompt,
  JudgeScope,
  readExamples,
  type JudgeInput,
  type JudgeOutput,
} from './verdict-judge.ts';
export type { JudgeProvider } from '../src/judge.ts';
export type { ModelResolver } from '../src/providers.ts';
export type { RouteTable } from '../src/routing.ts';
export type { UsageStore } from '../src/usage-store.ts';
