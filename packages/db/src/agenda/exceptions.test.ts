import { describe, expect, it } from 'vitest';
import { AvailabilityExceptionKind } from '../../generated/prisma/enums.ts';
import { toExceptions } from './exceptions.ts';

const time = (hhmm: string) => new Date(`1970-01-01T${hhmm}:00Z`);
const date = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe('toExceptions', () => {
  it('splits on-request weekdays and dates, and groups the windows of a date', () => {
    const { onRequest, dayOverrides } = toExceptions([
      {
        kind: AvailabilityExceptionKind.on_request,
        weekday: 6,
        onDate: null,
        startTime: null,
        endTime: null,
      },
      {
        kind: AvailabilityExceptionKind.on_request,
        weekday: null,
        onDate: date('2027-01-04'),
        startTime: null,
        endTime: null,
      },
      {
        kind: AvailabilityExceptionKind.hours,
        weekday: null,
        onDate: date('2027-01-05'),
        startTime: time('09:00'),
        endTime: time('12:00'),
      },
      {
        kind: AvailabilityExceptionKind.hours,
        weekday: null,
        onDate: date('2027-01-05'),
        startTime: time('14:00'),
        endTime: time('00:00'),
      },
    ]);
    expect(onRequest.weekdays).toEqual([6]);
    expect(onRequest.dates).toEqual([{ year: 2027, month: 1, day: 4 }]);
    expect(dayOverrides).toEqual([
      {
        date: { year: 2027, month: 1, day: 5 },
        windows: [
          { startMinute: 540, endMinute: 720 },
          { startMinute: 840, endMinute: 1440 },
        ],
      },
    ]);
  });
});
