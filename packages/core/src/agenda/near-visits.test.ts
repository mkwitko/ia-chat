import { describe, expect, it } from 'vitest';
import { besideVisits } from './near-visits.ts';

// H-274, the professional's own examples: one at 14h, offer 13h and 15h; 13h and 17h, offer 14h
// and 16h.

const HOUR = 3_600_000;
const at = (hour: number) => {
  const start = new Date(Date.UTC(2027, 0, 6, hour));
  return { start, end: new Date(start.getTime() + HOUR) };
};
const near = (free: readonly number[], booked: readonly number[]) => {
  const dayVisits = booked.map((hour) => at(hour));
  return besideVisits(
    free.map((hour) => ({ ...at(hour), dayVisits })),
    'UTC',
  ).map((slot) => slot.start.getUTCHours());
};

describe('besideVisits (H-274)', () => {
  it.each([
    {
      name: 'one visit: before and after',
      free: [9, 10, 13, 15, 16],
      booked: [14],
      want: [13, 15],
    },
    {
      name: 'two visits: between them',
      free: [12, 14, 15, 16, 18],
      booked: [13, 17],
      want: [14, 16],
    },
    { name: 'a full block: its ends', free: [9, 12, 16, 17], booked: [13, 14, 15], want: [12, 16] },
    { name: 'only far times: the closest', free: [9, 10], booked: [17], want: [10] },
    { name: 'a far visit and a near one', free: [10, 11, 12], booked: [9, 17], want: [10] },
    {
      name: 'morning and afternoon: no pair',
      free: [11, 15, 16],
      booked: [10, 14],
      want: [11, 15],
    },
    { name: 'nobody booked: none', free: [9, 10], booked: [], want: [] },
  ])('$name', ({ free, booked, want }) => {
    expect(near(free, booked)).toEqual(want);
  });

  it('marks nothing when the setting is off', () => {
    expect(besideVisits([at(9)], 'UTC')).toEqual([]);
  });
});
