import { describe, expect, it } from 'vitest';
import type { Fixture } from './fixtures.ts';
import { Cluster, finding, Invariant, withoutLast } from './findings.ts';
import { BehaviourCheck, checkReplay } from './replay-check.ts';

// H-85: a stale fixture still checks the code-level invariants; only behaviour waits for a
// live re-record.

const expected = [
  { invariant: Invariant.goal, cluster: Cluster.prompt },
  { invariant: Invariant.validatorBlocked, cluster: Cluster.validator },
];
const fixture = { expected } as unknown as Fixture;
const blocked = finding(Invariant.validatorBlocked, Cluster.validator, 'turno v2');
const goal = finding(Invariant.goal, Cluster.prompt, 'nenhum agendamento novo');
const doubleBooking = finding(Invariant.doubleBooking, Cluster.tool, 'a x b');

describe('replay check', () => {
  it('a stale fixture passes on code with its behaviour waiting for a re-record', () => {
    const check = checkReplay(fixture, [blocked], true);
    expect(check.codeSame).toBe(true);
    expect(check.behaviour).toBe(BehaviourCheck.needsRerecord);
  });

  it('a stale fixture fails when a code-level invariant changes', () => {
    expect(checkReplay(fixture, [blocked, doubleBooking, goal], true).codeSame).toBe(false);
    expect(checkReplay(fixture, [goal], true).codeSame).toBe(false);
  });

  it('a current fixture also checks behaviour', () => {
    expect(checkReplay(fixture, [blocked, goal], false).behaviour).toBe(BehaviourCheck.same);
    expect(checkReplay(fixture, [blocked], false).behaviour).toBe(BehaviourCheck.changed);
  });

  it('the judge error is behaviour, not code', () => {
    const judged = finding(Invariant.crashed, Cluster.judgeError, 'JSON');
    expect(checkReplay(fixture, [blocked, judged], true).codeSame).toBe(true);
  });

  it('drops only the last finding of an invariant (the turn cut by the tape end)', () => {
    const first = finding(Invariant.turnFailed, Cluster.state, 'turno v1');
    const last = finding(Invariant.turnFailed, Cluster.state, 'turno v3');
    expect(withoutLast([first, blocked, last], Invariant.turnFailed)).toEqual([first, blocked]);
  });
});
