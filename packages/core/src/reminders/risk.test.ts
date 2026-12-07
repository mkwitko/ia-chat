import { describe, expect, it } from 'vitest';
import { isNoShowRisk } from './risk.ts';

const NOW = new Date('2027-01-01T12:00:00Z');
const base = { now: NOW, firstEver: false, hadNoShow: false };

describe('isNoShowRisk (H-105)', () => {
  it('flags a first appointment, a past no-show and a booking more than 7 days ahead', () => {
    const soon = new Date('2027-01-03T12:00:00Z');
    expect(isNoShowRisk({ ...base, startsAt: soon, firstEver: true })).toBe(true);
    expect(isNoShowRisk({ ...base, startsAt: soon, hadNoShow: true })).toBe(true);
    expect(isNoShowRisk({ ...base, startsAt: new Date('2027-01-08T12:00:01Z') })).toBe(true);
  });

  it('leaves a regular client booked within 7 days alone', () => {
    expect(isNoShowRisk({ ...base, startsAt: new Date('2027-01-08T12:00:00Z') })).toBe(false);
  });
});
