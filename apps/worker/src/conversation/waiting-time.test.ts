import { describe, expect, it } from 'vitest';
import { openMinutes, waitedTooLong } from './waiting-time.ts';

const timezone = 'America/Sao_Paulo';
const at = (day: number, time: string) => new Date(`2026-12-${String(day)}T${time}:00-03:00`);

describe('how long a message waited (H-308)', () => {
  it.each([
    { name: '11:19 to 16:50', from: at(30, '11:19'), to: at(30, '16:50'), minutes: 331 },
    {
      name: '20:40 to 08:10 of the next day',
      from: at(29, '20:40'),
      to: at(30, '08:10'),
      minutes: 30,
    },
    {
      name: '23:30 to 08:05 of the next day',
      from: at(29, '23:30'),
      to: at(30, '08:05'),
      minutes: 5,
    },
    { name: '03:00 to 08:05', from: at(30, '03:00'), to: at(30, '08:05'), minutes: 5 },
    { name: 'a whole day', from: at(29, '12:00'), to: at(30, '12:00'), minutes: 780 },
  ])('$name', ({ from, to, minutes }) => {
    expect(openMinutes(from, to, timezone)).toBe(minutes);
  });

  it('gives up after an hour, or after the tenant pause when it is longer', () => {
    const [last, now] = [at(30, '10:00'), at(30, '11:30')];
    expect(waitedTooLong(last, now, { timezone, resumeAfterMinutes: 30 })).toBe(true);
    expect(waitedTooLong(last, now, { timezone, resumeAfterMinutes: 180 })).toBe(false);
    expect(waitedTooLong(last, at(30, '11:00'), { timezone, resumeAfterMinutes: 30 })).toBe(false);
  });
});
