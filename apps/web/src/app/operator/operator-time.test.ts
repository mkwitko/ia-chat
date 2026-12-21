import { describe, expect, it } from 'vitest';
import { addMonths, planDaysLeft, planEndsSoon } from './operator-time';

describe('addMonths', () => {
  it('adds months and clamps to the last day', () => {
    expect(addMonths(new Date(2027, 0, 15), 3)).toEqual(new Date(2027, 3, 15));
    expect(addMonths(new Date(2027, 0, 31), 1)).toEqual(new Date(2027, 1, 28));
  });
});

const NOW = new Date('2027-01-10T12:00:00Z');

describe('plan end', () => {
  it('counts whole days left, rounded up', () => {
    expect(planDaysLeft('2027-01-17T12:00:00Z', NOW)).toBe(7);
    expect(planDaysLeft('2027-01-17T12:00:01Z', NOW)).toBe(8);
    expect(planDaysLeft(null, NOW)).toBeNull();
    expect(planDaysLeft('2027-01-10T11:00:00Z', NOW)).toBeNull();
  });
  it('warns in the last 7 days only', () => {
    expect(planEndsSoon('2027-01-17T12:00:00Z', NOW)).toBe(true);
    expect(planEndsSoon('2027-01-18T12:00:00Z', NOW)).toBe(false);
    expect(planEndsSoon(null, NOW)).toBe(false);
  });
});
