import * as z from 'zod';

// RF-47 (owner, 03/12/2026): the professional picks up to three reminders, each between
// 30 minutes and 7 days before the appointment, none twice. Stored earliest first.

export const MAX_REMINDERS = 3;
export const MIN_REMINDER_OFFSET_MINUTES = 30;
const MINUTES_PER_DAY = 1_440;
const MAX_DAYS = 7;
export const MAX_REMINDER_OFFSET_MINUTES = MAX_DAYS * MINUTES_PER_DAY;
const DUPLICATE = 'duplicate_reminder';

export const reminderOffsetsSchema = z
  .array(z.int().min(MIN_REMINDER_OFFSET_MINUTES).max(MAX_REMINDER_OFFSET_MINUTES))
  .max(MAX_REMINDERS)
  .refine((offsets) => new Set(offsets).size === offsets.length, DUPLICATE)
  .transform((offsets) => [...offsets].sort((a, b) => b - a));
