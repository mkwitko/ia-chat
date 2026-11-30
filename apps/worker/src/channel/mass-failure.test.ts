import { describe, expect, it } from 'vitest';
import { isMassFailure } from './mass-failure.ts';

describe('isMassFailure (RF-29b)', () => {
  it('needs at least three drops and half of the checked channels', () => {
    expect(isMassFailure({ down: 2, checked: 2 })).toBe(false);
    expect(isMassFailure({ down: 3, checked: 10 })).toBe(false);
    expect(isMassFailure({ down: 3, checked: 6 })).toBe(true);
    expect(isMassFailure({ down: 5, checked: 5 })).toBe(true);
  });
});
