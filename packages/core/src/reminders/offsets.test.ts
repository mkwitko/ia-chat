import { describe, expect, it } from 'vitest';
import {
  MAX_REMINDER_OFFSET_MINUTES,
  MIN_REMINDER_OFFSET_MINUTES,
  reminderOffsetsSchema,
} from './offsets.ts';

const ok = (value: unknown) => reminderOffsetsSchema.safeParse(value).success;

describe('reminderOffsetsSchema', () => {
  it('takes none up to three reminders and returns them earliest first', () => {
    expect(ok([])).toBe(true);
    expect(reminderOffsetsSchema.parse([120, 10_080, 1_440])).toEqual([10_080, 1_440, 120]);
  });

  it('refuses a fourth reminder', () => {
    expect(ok([60, 120, 1_440, 2_880])).toBe(false);
  });

  it('keeps each reminder between 30 minutes and 7 days', () => {
    expect(ok([MIN_REMINDER_OFFSET_MINUTES, MAX_REMINDER_OFFSET_MINUTES])).toBe(true);
    expect(ok([MIN_REMINDER_OFFSET_MINUTES - 1])).toBe(false);
    expect(ok([MAX_REMINDER_OFFSET_MINUTES + 1])).toBe(false);
  });

  it('refuses the same time twice and fractions', () => {
    expect(ok([120, 120])).toBe(false);
    expect(ok([90.5])).toBe(false);
  });
});
