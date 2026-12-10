import { ALL_PERSONAS } from '@app/ai/lab';
import { describe, expect, it } from 'vitest';
import { findPersona, planJobs } from './plan.ts';
import { TRAIT_PROFILES, traitPersonas, withTraits } from './seed-traits.ts';

// Personas by traits: pairwise combinations, opt-in, ids apart from the fixed plain sample.

const PAIRWISE_FLOOR = 9; // three levels × three levels: at least 9 rows cover every pair
const GREEDY_CEILING = 25; // the greedy cover is not minimal, but far below 3^7 = 2187

describe('personas by traits', () => {
  it('covers the pairs with far fewer combinations than the 2187 of the full product', () => {
    expect(TRAIT_PROFILES.length).toBeGreaterThanOrEqual(PAIRWISE_FLOOR);
    expect(TRAIT_PROFILES.length).toBeLessThanOrEqual(GREEDY_CEILING);
    expect(TRAIT_PROFILES.every((text) => !text.includes('; ;'))).toBe(true);
  });

  it('keeps the goal and changes only the id and the way of talking', () => {
    const [first] = ALL_PERSONAS;
    if (!first) throw new Error('no persona');
    const traited = withTraits(first, 0);
    expect(traited.goal).toBe(first.goal);
    expect(traited.id).not.toBe(first.id);
    expect(traited.persona.startsWith(first.persona)).toBe(true);
  });

  it('leaves the plain plan alone and lets a traited job be found again', () => {
    const plain = planJobs();
    const traited = planJobs(undefined, undefined, true);
    expect(traited).toHaveLength(plain.length);
    expect(plain.every((job) => !job.evalCase.id.includes('+jeito-'))).toBe(true);
    const [persona] = traitPersonas(ALL_PERSONAS);
    if (!persona) throw new Error('no persona');
    expect(findPersona(persona.id)).toEqual(persona);
  });
});
