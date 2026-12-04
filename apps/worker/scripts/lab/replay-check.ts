import { expectedOf, type Fixture } from './fixtures.ts';
import { Cluster, Invariant, type Finding } from './findings.ts';

// H-85: what a replay proves. The tape holds what the model, Jev and the patient said then; the
// code that reads those answers (prefilters, validator, tools, send lock, auditor) runs now. So
// the code-level invariants hold on every fixture, stale or not: a change there fails CI. What
// depends on what the model would say NOW (persona goal, the judge) is only checked on a fixture
// recorded with the current prompt and models; on a stale one it waits for a live re-record.

const BEHAVIOUR_INVARIANTS = new Set<string>([Invariant.goal]);
const BEHAVIOUR_CLUSTERS = new Set<string>([Cluster.judgeError]);

type Expected = Fixture['expected'];

export const isBehaviour = (item: Expected[number]): boolean =>
  BEHAVIOUR_INVARIANTS.has(item.invariant) || BEHAVIOUR_CLUSTERS.has(item.cluster);

export const codeLevel = (list: Expected): Expected => list.filter((item) => !isBehaviour(item));
export const behaviourLevel = (list: Expected): Expected => list.filter(isBehaviour);

const same = (a: Expected, b: Expected) => JSON.stringify(a) === JSON.stringify(b);

export const BehaviourCheck = {
  same: 'same',
  changed: 'changed',
  /** Stale fixture: the model would answer differently now; record it again live. */
  needsRerecord: 'needs_rerecord',
} as const;
export type BehaviourCheck = (typeof BehaviourCheck)[keyof typeof BehaviourCheck];

export interface ReplayCheck {
  /** The code-level invariants found now equal the recorded ones. */
  codeSame: boolean;
  behaviour: BehaviourCheck;
  got: Expected;
}

export function checkReplay(
  fixture: Fixture,
  findings: readonly Finding[],
  stale: boolean,
): ReplayCheck {
  const got = expectedOf(findings);
  const codeSame = same(codeLevel(got), codeLevel(fixture.expected));
  if (stale) return { codeSame, behaviour: BehaviourCheck.needsRerecord, got };
  const behaviourSame = same(behaviourLevel(got), behaviourLevel(fixture.expected));
  return { codeSame, behaviour: behaviourSame ? BehaviourCheck.same : BehaviourCheck.changed, got };
}

/** One line for the terminal: ids and invariant names, no message text. */
export function replayLine(name: string, check: ReplayCheck): string {
  const code = check.codeSame ? 'código igual' : 'CÓDIGO MUDOU';
  const behaviour = {
    same: 'comportamento igual',
    changed: 'COMPORTAMENTO MUDOU',
    needs_rerecord: 'comportamento precisa regravar ao vivo (pnpm lab --rerun-stale)',
  }[check.behaviour];
  return `${code}; ${behaviour}: ${name}`;
}
