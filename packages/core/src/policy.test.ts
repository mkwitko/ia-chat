import { describe, expect, it } from 'vitest';
import { mergePolicies, parsePolicy, Sensitivity } from './policy.ts';

describe('mergePolicies (H-68)', () => {
  const salon = parsePolicy({
    sensitivity: Sensitivity.none,
    vocabulary: 'cliente',
    urgencyTerms: [],
    forbiddenTerms: ['garantido'],
  });
  const psychology = parsePolicy({
    urgencyTerms: ['pensando em morrer'],
    forbiddenTerms: ['cura', 'garantido'],
  });

  it('adds the other areas safety rules and keeps the main vocabulary', () => {
    const merged = mergePolicies(salon, [psychology]);
    expect(merged.urgencyTerms).toEqual(['pensando em morrer']);
    expect(merged.forbiddenTerms).toEqual(['garantido', 'cura']);
    expect(merged.sensitivity).toBe(Sensitivity.health);
    expect(merged.vocabulary).toBe('cliente');
  });

  it('is the main policy when there are no other areas', () => {
    expect(mergePolicies(salon, [])).toEqual(salon);
  });
});
