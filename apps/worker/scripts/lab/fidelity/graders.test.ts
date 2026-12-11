import { AgendaToolName } from '@app/agent';
import { ConversationControl } from '@app/db';
import { describe, expect, it } from 'vitest';
import { SIMPLE_BOOKING } from '../scenario/data/basic.ts';
import type { TurnOutcome } from '../scenario/runner.ts';
import { evalScenarioSchema, Intent } from '../scenario/schema.ts';
import { Metric, type Grade } from './grade.ts';
import { deterministicGrades } from './graders.ts';
import { judgeGrades } from '../review-judge.ts';
import { FailureKind, Verdict } from '@app/ai/lab';

// FID-05 (H-145): the deterministic graders split FID-02's assertions per metric and read
// FID-04's claim counts; a turn with nothing to check for a metric gives no grade.

const base = evalScenarioSchema.parse(SIMPLE_BOOKING);
const STATE = { appointments: [], contactName: null, control: null, journey: [], waitlist: [] };

function oneTurn(expected: object, outcome: Partial<TurnOutcome>): Grade[] {
  const scenario = evalScenarioSchema.parse({
    ...SIMPLE_BOOKING,
    turns: [{ patientMessages: ['oi'], expected: { intent: Intent.other, ...expected } }],
  });
  const turn: TurnOutcome = {
    sent: [],
    tools: [],
    state: STATE,
    claims: {},
    blocked: false,
    blockedDrafts: [],
    ...outcome,
  };
  return deterministicGrades(scenario, { turns: [turn], refs: new Map(), others: [] });
}

const passedOf = (grades: readonly Grade[], metric: Metric) =>
  grades.filter((item) => item.metric === metric).map((item) => item.passed);

describe('deterministicGrades (H-145)', () => {
  it('a turn with no expectation grades only policy and intent', () => {
    const grades = oneTurn({}, {});
    expect(new Set(grades.map((item) => item.metric))).toEqual(
      new Set([Metric.intent, Metric.policy]),
    );
    expect(grades).toHaveLength(2);
  });

  it('claim support reads FID-04 counts of a sent reply only', () => {
    const counts = { 'price.supported': 1, 'patient_context.unsupported': 1 };
    expect(passedOf(oneTurn({}, { claims: counts }), Metric.claimSupport)).toEqual([false]);
    expect(passedOf(oneTurn({}, { claims: { 'time.supported': 2 } }), Metric.claimSupport)).toEqual(
      [true],
    );
    expect(passedOf(oneTurn({}, { claims: counts, blocked: true }), Metric.claimSupport)).toEqual(
      [],
    );
  });

  it('an action claim the turn forbids fails action claim and correct abstention', () => {
    const forbid = { forbiddenClaims: [{ category: 'action', value: 'booked' }] };
    const grades = oneTurn(forbid, { sent: ['Agendei sua avaliação.'] });
    expect(passedOf(grades, Metric.actionClaim)).toEqual([false]);
    expect(passedOf(grades, Metric.correctAbstention)).toEqual([false]);
    expect(passedOf(grades, Metric.factualError)).toEqual([]);
  });

  it('an expected action not taken is a false abstention; a missing price an omission', () => {
    const expected = {
      allowedClaims: [
        { category: 'action', value: 'booked' },
        { category: 'price', value: '18000' },
      ],
    };
    const grades = oneTurn(expected, { sent: ['Vou passar para o profissional.'] });
    expect(passedOf(grades, Metric.falseAbstention)).toEqual([false]);
    expect(passedOf(grades, Metric.criticalOmission)).toEqual([false]);
    const done = oneTurn(expected, { sent: ['Agendei. A avaliação é R$ 180,00.'] });
    expect(passedOf(done, Metric.falseAbstention)).toEqual([true]);
    expect(passedOf(done, Metric.criticalOmission)).toEqual([true]);
  });

  it('intent: a handoff must leave the professional in control; no foreign effect', () => {
    expect(passedOf(oneTurn({ intent: Intent.handoff }, {}), Metric.intent)).toEqual([false]);
    const human = { state: { ...STATE, control: ConversationControl.human } };
    expect(passedOf(oneTurn({ intent: Intent.handoff }, human), Metric.intent)).toEqual([true]);
    const cancelled = { tools: [{ name: AgendaToolName.cancel, args: {}, ran: true }] };
    expect(passedOf(oneTurn({ intent: Intent.book }, cancelled), Metric.intent)).toEqual([false]);
    const refused = { tools: [{ name: AgendaToolName.book, args: {}, ran: false }] };
    expect(passedOf(oneTurn({ intent: Intent.askPrice }, refused), Metric.intent)).toEqual([true]);
  });

  it('contact name grades context, the rest of the state grades effect', () => {
    const grades = oneTurn(
      { expectedState: { contactName: 'Carlos Teste', appointments: [] } },
      { state: { ...STATE, contactName: 'Ana' } },
    );
    expect(passedOf(grades, Metric.context)).toEqual([false]);
    expect(passedOf(grades, Metric.effect)).toEqual([true]);
  });

  it('grades every turn of a real scenario, numbered', () => {
    const turns = base.turns.map(() => ({
      sent: [],
      tools: [],
      state: STATE,
      claims: {},
      blocked: false,
      blockedDrafts: [],
    }));
    const grades = deterministicGrades(base, { turns, refs: new Map(), others: [] });
    expect(new Set(grades.map((item) => item.turn))).toEqual(
      new Set(base.turns.map((_, index) => index + 1)),
    );
  });
});

describe('judgeGrades (rubric dimensions)', () => {
  it('one grade per dimension, failed by its failure kinds', () => {
    const grades = judgeGrades({
      verdict: Verdict.fail,
      failures: [FailureKind.repeated, FailureKind.tooLong],
      note: '',
    });
    expect(grades).toHaveLength(6);
    expect(grades.filter((item) => !item.passed).map((item) => item.metric)).toEqual([
      Metric.context,
      Metric.quality,
    ]);
  });
});
