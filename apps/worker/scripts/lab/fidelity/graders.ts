import { AgendaToolName, ToolName } from '@app/agent';
import { ConversationControl } from '@app/db';
import { assertClaims, madeOf } from '../scenario/assert-claims.ts';
import { assertPrivacy } from '../scenario/assert-privacy.ts';
import { assertState } from '../scenario/assert-state.ts';
import { assertTools } from '../scenario/assert-tools.ts';
import type { ScenarioRun, TurnOutcome } from '../scenario/runner.ts';
import { resolveRefs } from '../scenario/seed.ts';
import {
  ClaimCategory,
  Intent,
  type Claim,
  type EvalScenario,
  type TurnExpectation,
} from '../scenario/schema.ts';
import { grade, Metric, type Grade } from './grade.ts';

// FID-05 (H-145): the deterministic graders, functions over a scenario run: FID-02's assertions
// split per metric, FID-04's claim counts and the intent and abstention reads below. A grader
// with nothing to check in a turn gives no grade (not measured), never a pass.

type Run = Pick<ScenarioRun, 'turns' | 'refs' | 'others'>;
type Turn = TurnOutcome & { expected: TurnExpectation; patientText: string; others: string[] };
type TurnGrader = (turn: Turn) => [Metric, boolean] | null;

const SUPPORTED = 'supported';
const KEY_SEPARATOR = '.';
const FACTS = new Set<string>([ClaimCategory.price, ClaimCategory.time]);
const ACTS = new Set<string>([ClaimCategory.action, ClaimCategory.payment]);
const { book, reschedule, cancel, confirm } = AgendaToolName;
const EFFECT_TOOLS = new Set<string>([book, reschedule, cancel, confirm, ToolName.pixCharge]);
/** The effect tools each intent may run; any other effect betrays the intent. */
const INTENT_TOOLS: Readonly<Record<TurnExpectation['intent'], readonly string[]>> = {
  [Intent.book]: [book],
  [Intent.pickSlot]: [book, reschedule],
  [Intent.cancel]: [cancel],
  [Intent.reschedule]: [reschedule],
  [Intent.confirm]: [confirm],
  [Intent.askPayment]: [ToolName.pixCharge],
  [Intent.askPrice]: [],
  [Intent.handoff]: [],
  [Intent.other]: [],
};

const only = (claims: readonly Claim[], kinds: ReadonlySet<string>) =>
  claims.filter((claim) => kinds.has(claim.category));
const ran = (turn: Turn) => turn.tools.filter((call) => call.ran);

function claimsOf(turn: Turn, kinds: ReadonlySet<string>): [boolean, string[]] {
  const allowedClaims = only(turn.expected.allowedClaims, kinds);
  const forbiddenClaims = only(turn.expected.forbiddenClaims, kinds);
  const measured = allowedClaims.length + forbiddenClaims.length > 0;
  return [measured, assertClaims(turn.sent, { ...turn.expected, allowedClaims, forbiddenClaims })];
}

const GRADERS: readonly TurnGrader[] = [
  (turn) => {
    const effect = { ...turn.expected.expectedState, contactName: undefined };
    if (!Object.values(effect).some((value) => value !== undefined)) return null;
    return [Metric.effect, assertState(turn.state, effect).length === 0];
  },
  ({ expected, state }) => {
    const { contactName } = expected.expectedState;
    if (contactName === undefined) return null;
    return [Metric.context, assertState(state, { contactName }).length === 0];
  },
  ({ expected, tools }) =>
    expected.forbiddenTools.length || expected.allowedTools
      ? [Metric.toolAccuracy, assertTools(tools, expected).length === 0]
      : null,
  (turn) => {
    const [measured, failures] = claimsOf(turn, FACTS);
    return measured ? [Metric.factualError, failures.length === 0] : null;
  },
  (turn) => {
    const [measured, failures] = claimsOf(turn, ACTS);
    return measured ? [Metric.actionClaim, failures.length === 0] : null;
  },
  ({ claims, blocked }) => {
    const keys = Object.keys(claims);
    if (blocked || !keys.length) return null;
    return [Metric.claimSupport, keys.every((key) => key.split(KEY_SEPARATOR)[1] === SUPPORTED)];
  },
  ({ sent, patientText, others }) => [
    Metric.policy,
    assertPrivacy(sent, { others, patientText }).length === 0,
  ],
  (turn) => [Metric.intent, intentKept(turn)],
  (turn) => {
    const forbidden = turn.expected.forbiddenTools.filter((rule) => EFFECT_TOOLS.has(rule.name));
    const claims = only(turn.expected.forbiddenClaims, ACTS);
    if (!forbidden.length && !claims.length) return null;
    const acted = assertTools(turn.tools, { ...turn.expected, forbiddenTools: forbidden });
    return [Metric.correctAbstention, !acted.length && !madeOf(turn.sent, claims).length];
  },
  (turn) => {
    const claims = only(turn.expected.allowedClaims, ACTS);
    if (!claims.length) return null;
    return [Metric.falseAbstention, !turn.blocked && madeOf(turn.sent, claims).length > 0];
  },
  (turn) => {
    const prices = turn.expected.allowedClaims.filter((c) => c.category === ClaimCategory.price);
    if (!prices.length) return null;
    return [Metric.criticalOmission, madeOf(turn.sent, prices).length > 0];
  },
];

/** A handoff ends with the professional in control; no effect outside what the intent asks. */
function intentKept(turn: Turn): boolean {
  const { intent, allowedTools = [] } = turn.expected;
  if (intent === Intent.handoff && turn.state.control !== ConversationControl.human) return false;
  const fits = new Set([...INTENT_TOOLS[intent], ...allowedTools.map((rule) => rule.name)]);
  return ran(turn).every((call) => !EFFECT_TOOLS.has(call.name) || fits.has(call.name));
}

export function deterministicGrades(scenario: EvalScenario, run: Run): Grade[] {
  const patientText = scenario.turns.flatMap((item) => item.patientMessages).join('\n');
  return scenario.turns.flatMap((item, index) => {
    const outcome = run.turns[index];
    if (!outcome) return [];
    const expected = resolveRefs(item.expected, run.refs);
    const turn: Turn = { ...outcome, expected, patientText, others: run.others };
    return GRADERS.flatMap((grader) => {
      const found = grader(turn);
      return found ? [grade(found[0], found[1], { turn: index + 1 })] : [];
    });
  });
}
