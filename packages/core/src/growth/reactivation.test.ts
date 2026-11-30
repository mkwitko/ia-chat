import { describe, expect, it } from 'vitest';
import { reactivationCostCents, reactivationParams } from './reactivation.ts';

describe('reactivation (H-57)', () => {
  it('estimates the Meta marketing cost in whole cents, rounded up', () => {
    expect(reactivationCostCents(0)).toBe(0);
    expect(reactivationCostCents(1)).toBe(33); // R$ 0,3217
    expect(reactivationCostCents(10)).toBe(322);
  });

  it('greets by first name, or generically without one', () => {
    const named = reactivationParams({ contactName: ' Maria  Souza ', businessName: 'Clínica X' });
    expect(named).toEqual(['Maria', 'Clínica X']);
    expect(reactivationParams({ contactName: null, businessName: 'Clínica X' })[0]).toBe(
      'tudo bem',
    );
  });
});
