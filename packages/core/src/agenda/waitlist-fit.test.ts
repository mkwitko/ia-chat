import { describe, expect, it } from 'vitest';
import { DayPeriod } from './spread.ts';
import { fitsWaitlist } from './waitlist-fit.ts';

// JOR-05 (H-131): the period and the weekday of the freed slot filter who gets the offer.

const TZ = 'America/Sao_Paulo';
// Mon 2027-01-04 09:00 and 15:00 in Sao Paulo.
const MONDAY_MORNING = new Date('2027-01-04T12:00:00Z');
const MONDAY_AFTERNOON = new Date('2027-01-04T18:00:00Z');
const MONDAY = 1;
const TUESDAY = 2;

describe('fitsWaitlist', () => {
  it('an entry with no period and no day takes any slot', () => {
    expect(fitsWaitlist({ periods: [], weekdays: [] }, MONDAY_MORNING, TZ)).toBe(true);
  });

  it('the period filters', () => {
    const mornings = { periods: [DayPeriod.morning], weekdays: [] };
    expect(fitsWaitlist(mornings, MONDAY_MORNING, TZ)).toBe(true);
    expect(fitsWaitlist(mornings, MONDAY_AFTERNOON, TZ)).toBe(false);
  });

  it('the weekday filters, in the clinic time zone', () => {
    expect(fitsWaitlist({ periods: [], weekdays: [MONDAY] }, MONDAY_MORNING, TZ)).toBe(true);
    expect(fitsWaitlist({ periods: [], weekdays: [TUESDAY] }, MONDAY_MORNING, TZ)).toBe(false);
  });

  it('both must hold when both are set', () => {
    const filter = { periods: [DayPeriod.afternoon], weekdays: [MONDAY] };
    expect(fitsWaitlist(filter, MONDAY_AFTERNOON, TZ)).toBe(true);
    expect(fitsWaitlist(filter, MONDAY_MORNING, TZ)).toBe(false);
  });
});
