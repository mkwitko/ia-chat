import { describe, expect, it } from 'vitest';
import {
  EMPTY_EXCEPTIONS,
  toggled,
  withDateHours,
  withDateOnRequest,
  withoutDate,
} from './exceptions-model';

const HOURS = { date: '2027-01-05', windows: [{ start: '09:00', end: '12:00' }] };

describe('exceptions model', () => {
  it('toggles a weekday on and off', () => {
    expect(toggled([6], 0)).toEqual([6, 0]);
    expect(toggled([6, 0], 6)).toEqual([0]);
  });

  it('keeps on-request dates once and in order', () => {
    const set = withDateOnRequest(withDateOnRequest(EMPTY_EXCEPTIONS, '2027-02-01'), '2027-01-04');
    expect(set.dates).toEqual(['2027-01-04', '2027-02-01']);
    expect(withDateOnRequest(set, '2027-01-04')).toBe(set);
  });

  it('a date is on request or has its own hours, never both', () => {
    const asked = withDateOnRequest(EMPTY_EXCEPTIONS, HOURS.date);
    const hours = withDateHours(asked, HOURS);
    expect(hours.dates).toEqual([]);
    expect(hours.overrides).toEqual([HOURS]);
    expect(withDateOnRequest(hours, HOURS.date).overrides).toEqual([]);
  });

  it('ignores hours that end before they start, and removes a date from both lists', () => {
    const bad = { date: HOURS.date, windows: [{ start: '12:00', end: '09:00' }] };
    expect(withDateHours(EMPTY_EXCEPTIONS, bad)).toBe(EMPTY_EXCEPTIONS);
    expect(withoutDate(withDateHours(EMPTY_EXCEPTIONS, HOURS), HOURS.date).overrides).toEqual([]);
  });
});
