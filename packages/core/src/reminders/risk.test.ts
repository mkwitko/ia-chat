import { describe, expect, it } from 'vitest';
import { isNoShowRisk, noShowRiskReasons, RiskReason } from './risk.ts';

const NOW = new Date('2027-01-01T12:00:00Z');
const SOON = new Date('2027-01-03T12:00:00Z');
const base = { now: NOW, startsAt: SOON, firstEver: false, hadNoShow: false };

describe('isNoShowRisk (H-105)', () => {
  it('flags a first appointment, a past no-show and a booking more than 7 days ahead', () => {
    expect(isNoShowRisk({ ...base, firstEver: true })).toBe(true);
    expect(isNoShowRisk({ ...base, hadNoShow: true })).toBe(true);
    expect(isNoShowRisk({ ...base, startsAt: new Date('2027-01-08T12:00:01Z') })).toBe(true);
  });

  it('leaves a regular client booked within 7 days alone', () => {
    expect(isNoShowRisk({ ...base, startsAt: new Date('2027-01-08T12:00:00Z') })).toBe(false);
  });
});

describe('noShowRiskReasons (H-132): each signal, in plain rules', () => {
  it('names every reason that applies, in a fixed order', () => {
    const all = {
      ...base,
      startsAt: new Date('2027-01-20T12:00:00Z'),
      firstEver: true,
      hadNoShow: true,
      reschedules: 2,
      reminderUnanswered: true,
    };
    expect(noShowRiskReasons(all)).toEqual([
      RiskReason.firstVisit,
      RiskReason.earlierNoShow,
      RiskReason.bookedFarAhead,
      RiskReason.rescheduledOften,
      RiskReason.reminderUnanswered,
    ]);
  });

  it('counts two or more reschedules, not one', () => {
    expect(noShowRiskReasons({ ...base, reschedules: 1 })).toEqual([]);
    expect(noShowRiskReasons({ ...base, reschedules: 2 })).toEqual([RiskReason.rescheduledOften]);
  });

  it('flags a reminder that got no reply', () => {
    expect(noShowRiskReasons({ ...base, reminderUnanswered: true })).toEqual([
      RiskReason.reminderUnanswered,
    ]);
    expect(isNoShowRisk({ ...base, reminderUnanswered: false })).toBe(false);
  });
});
