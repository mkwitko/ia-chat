import { AgendaToolName } from '@app/agent';
import { MS_PER_DAY } from '@app/core';
import { AgendaError } from '@app/db';

// H-175: when a number is a finding. Every limit is conservative on purpose: a false alarm costs
// the professional's trust, a late one costs one more hour. A rate is judged against the tenant's
// own previous week, never against another tenant.

export const WINDOW_HOURS = 24;
export const MS_PER_HOUR = 3_600_000;
export const WINDOW_MS = WINDOW_HOURS * MS_PER_HOUR;
/** The tenant's "normal": the 7 days before the window (the window itself is left out). */
export const BASELINE_DAYS = 7;
export const BASELINE_MS = BASELINE_DAYS * MS_PER_DAY;

/** Fewer events than this in the window and a rate says nothing (a 1-in-2 failure is bad luck). */
export const MIN_SAMPLE = 10;
/** At least this many bad events in the window, whatever the rate. */
export const MIN_BAD = 3;
/**
 * The window rate must be at least this many times the tenant's own baseline rate. A baseline with
 * fewer than MIN_SAMPLE events is ignored (treated as 0%): only the floor applies.
 */
export const SPIKE_RATIO = 3;
/** From this window rate the finding is critical. */
export const CRITICAL_RATE = 0.5;

/** Lowest window rate that can be a finding, per signal (also reached by a bad baseline times the ratio). */
export const RATE_FLOOR = {
  toolFailures: 0.25,
  calendar: 0.25,
  handoffs: 0.4,
  sendFailures: 0.1,
  slowReplies: 0.3,
} as const;

/** A reply that took longer than this, from the turn starting to it finishing, is a slow one. */
export const SLOW_REPLY_MS = 120_000;
/** A patient message unanswered for this long while the assistant is in charge is "stuck". */
export const STUCK_HOURS = 6;
export const STUCK_MS = STUCK_HOURS * MS_PER_HOUR;
/** From this many stuck conversations the finding is critical. */
export const STUCK_CRITICAL = 3;
/** The most turns read per period for the slow-reply rate. */
export const MAX_TURNS_READ = 5000;

/** Tool answers that mean "the Google calendar could not be read or written". */
export const CALENDAR_CODES: readonly string[] = [
  AgendaError.calendarUnavailable,
  AgendaError.notSynced,
];
/** The tools that depend on the calendar: the base of its error rate. */
export const CALENDAR_TOOLS: readonly string[] = [
  AgendaToolName.availability,
  AgendaToolName.book,
  AgendaToolName.reschedule,
  AgendaToolName.cancel,
];
