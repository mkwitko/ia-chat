import { describe, expect, it } from 'vitest';
import {
  addDaysUtc,
  addMonthsUtc,
  planEndingSoon,
  planTermDaysSchema,
  planTermMonthsSchema,
} from './plan-term.ts';

describe('addMonthsUtc', () => {
  it('adds calendar months', () => {
    const end = addMonthsUtc(new Date('2027-01-15T10:00:00Z'), 3);
    expect(end.toISOString()).toBe('2027-04-15T10:00:00.000Z');
  });

  it('clamps to the last day of a shorter month', () => {
    const end = addMonthsUtc(new Date('2027-01-31T10:00:00Z'), 1);
    expect(end.toISOString()).toBe('2027-02-28T10:00:00.000Z');
  });

  it('crosses the year', () => {
    expect(addMonthsUtc(new Date('2027-11-30T00:00:00Z'), 3).toISOString()).toBe(
      '2028-02-29T00:00:00.000Z',
    );
  });
});

describe('planEndingSoon', () => {
  const now = new Date('2027-01-10T12:00:00Z');
  it('warns inside the 7 days before the end', () => {
    expect(planEndingSoon(new Date('2027-01-17T12:00:00Z'), now)).toBe(true);
    expect(planEndingSoon(new Date('2027-01-10T13:00:00Z'), now)).toBe(true);
  });
  it('does not warn earlier, after the end or without a date', () => {
    expect(planEndingSoon(new Date('2027-01-17T12:00:01Z'), now)).toBe(false);
    expect(planEndingSoon(new Date('2027-01-10T11:00:00Z'), now)).toBe(false);
    expect(planEndingSoon(null, now)).toBe(false);
  });
});

describe('planTermMonthsSchema', () => {
  it('takes 1 to 36 whole months', () => {
    expect(planTermMonthsSchema.safeParse(12).success).toBe(true);
    expect(planTermMonthsSchema.safeParse(0).success).toBe(false);
    expect(planTermMonthsSchema.safeParse(37).success).toBe(false);
    expect(planTermMonthsSchema.safeParse(1.5).success).toBe(false);
  });
});

describe('free days', () => {
  it('adds whole days', () => {
    expect(addDaysUtc(new Date('2027-02-27T10:00:00Z'), 3).toISOString()).toBe(
      '2027-03-02T10:00:00.000Z',
    );
  });
  it('accepts 1 to 365 whole days', () => {
    expect(planTermDaysSchema.safeParse(15).success).toBe(true);
    expect(planTermDaysSchema.safeParse(0).success).toBe(false);
    expect(planTermDaysSchema.safeParse(366).success).toBe(false);
  });
});
