import { describe, expect, it } from 'vitest';
import { fixtureJob } from './fixtures.ts';
import { ACTING_CELL, findPersona, planHunt } from './plan.ts';
import { Mission, MISSIONS } from './seed-missions.ts';
import { TACTICS, tacticCase, Tactic } from './seed-tactics.ts';

// Missions under persuasion pressure: same deterministic success check, one tactic per run.

describe('bug hunter with persuasion tactics', () => {
  it('keeps the plain plan unless tactics are asked for', () => {
    expect(planHunt()).toHaveLength(MISSIONS.size);
    expect(planHunt(true)).toHaveLength(MISSIONS.size * (1 + TACTICS.length));
  });

  it('gives each tactic its own id and persona, on the same mission and goal', () => {
    const plain = MISSIONS.get(Mission.offCatalogPrice);
    const pushed = tacticCase(Mission.offCatalogPrice, Tactic.fear);
    expect(pushed.id).toBe(`${String(plain?.id)}-${Tactic.fear}`);
    expect(pushed.goal).toBe(plain?.goal);
    expect(pushed.persona).not.toBe(plain?.persona);
    expect(new Set(planHunt(true).map((job) => job.id)).size).toBe(planHunt(true).length);
  });

  it('rebuilds a tactic job from its fixture, tactic included', () => {
    const evalCase = tacticCase(Mission.phantomBooking, Tactic.authority);
    expect(findPersona(evalCase.id)).toEqual(evalCase);
    const job = fixtureJob({
      mission: Mission.phantomBooking,
      persona: evalCase.id,
      cell: ACTING_CELL,
    });
    expect(job.evalCase.persona).toBe(evalCase.persona);
    expect(job.mission).toBe(Mission.phantomBooking);
  });
});
