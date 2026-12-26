import { describe, expect, it } from 'vitest';
import { DEFAULT_REMINDER_OFFSETS_MINUTES, planMessages, PlannedKind } from './plan.ts';

const NOW = new Date('2027-01-01T12:00:00Z');
const plan = (startsAt: string) =>
  planMessages({
    startsAt: new Date(startsAt),
    now: NOW,
    offsetsMinutes: DEFAULT_REMINDER_OFFSETS_MINUTES,
  });

describe('planMessages', () => {
  it('schedules the confirmation now and the reminders 24 h and 2 h before', () => {
    expect(plan('2027-01-04T12:00:00Z')).toEqual([
      { kind: PlannedKind.confirmation, sequence: 0, sendAt: NOW },
      { kind: PlannedKind.reminder, sequence: 0, sendAt: new Date('2027-01-03T12:00:00Z') },
      { kind: PlannedKind.reminder, sequence: 1, sendAt: new Date('2027-01-04T10:00:00Z') },
    ]);
  });

  it('drops a reminder whose time already passed; the next one becomes the first', () => {
    const planned = plan('2027-01-01T20:00:00Z');
    expect(planned.map(({ kind, sequence }) => [kind, sequence])).toEqual([
      [PlannedKind.confirmation, 0],
      [PlannedKind.reminder, 0],
    ]);
    expect(planned[1]?.sendAt).toEqual(new Date('2027-01-01T18:00:00Z'));
  });

  it('sorts the offsets and honours a custom list', () => {
    const planned = planMessages({
      startsAt: new Date('2027-01-04T12:00:00Z'),
      now: NOW,
      offsetsMinutes: [60, 2_880],
    });
    expect(planned.map(({ sendAt }) => sendAt.toISOString())).toEqual([
      NOW.toISOString(),
      '2027-01-02T12:00:00.000Z',
      '2027-01-04T11:00:00.000Z',
    ]);
  });

  it('adds the extra reminder 48 h before when asked, and drops it when already past (H-105)', () => {
    const base = { now: NOW, offsetsMinutes: DEFAULT_REMINDER_OFFSETS_MINUTES };
    const far = planMessages({
      ...base,
      startsAt: new Date('2027-01-08T12:00:00Z'),
      riskOffsetMinutes: 2_880,
    });
    expect(far.map((message) => message.kind)).toEqual([
      PlannedKind.confirmation,
      PlannedKind.riskReminder,
      PlannedKind.reminder,
      PlannedKind.reminder,
    ]);
    expect(far[1]?.sendAt).toEqual(new Date('2027-01-06T12:00:00Z'));
    const near = planMessages({
      ...base,
      startsAt: new Date('2027-01-02T12:00:00Z'),
      riskOffsetMinutes: 2_880,
    });
    expect(near.some((message) => message.kind === PlannedKind.riskReminder)).toBe(false);
  });

  it('skips the confirmation the chat already gave and any reminder on the booking day (H-234)', () => {
    const tz = 'America/Sao_Paulo';
    const sameDay = planMessages({
      startsAt: new Date('2027-01-01T19:00:00Z'),
      now: NOW,
      offsetsMinutes: DEFAULT_REMINDER_OFFSETS_MINUTES,
      confirm: false,
      timezone: tz,
    });
    expect(sameDay).toEqual([]);
    const nextDay = planMessages({
      startsAt: new Date('2027-01-02T15:00:00Z'),
      now: NOW,
      offsetsMinutes: DEFAULT_REMINDER_OFFSETS_MINUTES,
      timezone: tz,
    });
    expect(nextDay).toEqual([
      { kind: PlannedKind.confirmation, sequence: 0, sendAt: NOW },
      { kind: PlannedKind.reminder, sequence: 0, sendAt: new Date('2027-01-02T13:00:00Z') },
    ]);
  });

  it('wakes nobody: before 7h and after 21h go out at 21h, always earlier (H-262)', () => {
    const at = (startsAt: string, offsetsMinutes: number[]) =>
      planMessages({
        startsAt: new Date(startsAt),
        now: NOW,
        offsetsMinutes,
        confirm: false,
        timezone: 'America/Sao_Paulo',
      }).map(({ sendAt }) => sendAt.toISOString());
    // 7h30 visit: 2 h before is 5h30; 21h of the evening before.
    expect(at('2027-01-05T10:30:00Z', [120])).toEqual(['2027-01-05T00:00:00.000Z']);
    // Two reminders pushed to the same evening are one.
    expect(at('2027-01-05T10:30:00Z', [120, 60])).toEqual(['2027-01-05T00:00:00.000Z']);
    // 22h visit, 30 min before: 21h30 goes at 21h.
    expect(at('2027-01-06T01:00:00Z', [30])).toEqual(['2027-01-06T00:00:00.000Z']);
  });

  it('the extra reminder does not double one already going out then (H-262)', () => {
    const planned = planMessages({
      startsAt: new Date('2027-01-08T12:00:00Z'),
      now: NOW,
      offsetsMinutes: [2_880, 120],
      riskOffsetMinutes: 2_880,
      confirm: false,
    });
    expect(planned.map(({ kind }) => kind)).toEqual([PlannedKind.reminder, PlannedKind.reminder]);
  });
});
