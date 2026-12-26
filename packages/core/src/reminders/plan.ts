import { MS_PER_MINUTE, localParts } from '../agenda/zoned.ts';

// RF-46 and RF-47: what to schedule when an appointment is booked.

/** RF-47: first reminder 24 h before, second 2 h before; the tenant may change both. */
const MINUTES_PER_DAY = 1_440;
const TWO_HOURS = 120;
const WAKE_MINUTES = 420; // 7h
const QUIET_MINUTES = 1_260; // 21h
const NEAR_MINUTES = 60;
export const DEFAULT_REMINDER_OFFSETS_MINUTES: readonly number[] = [MINUTES_PER_DAY, TWO_HOURS];

export const PlannedKind = {
  confirmation: 'confirmation',
  reminder: 'reminder',
  /** H-105: the extra reminder for an appointment at risk of a no-show. */
  riskReminder: 'risk_reminder',
} as const;
export type PlannedKind = (typeof PlannedKind)[keyof typeof PlannedKind];

export interface PlannedMessage {
  kind: PlannedKind;
  /** 0 for the confirmation and for the first reminder that will go out; 1 for the next. */
  sequence: number;
  sendAt: Date;
}

export interface PlanInput {
  startsAt: Date;
  now: Date;
  offsetsMinutes: readonly number[];
  /** H-105: when set, one extra reminder this many minutes before (skipped if already past). */
  riskOffsetMinutes?: number | undefined;
  /** H-234: false when the chat already confirmed the booking; no second confirmation. */
  confirm?: boolean | undefined;
  /** H-234: given, no reminder goes out on the booking's own local day. */
  timezone?: string | undefined;
}

const dayKey = (instant: Date, timezone: string) => {
  const { year, month, day } = localParts(instant, timezone);
  return `${String(year)}-${String(month)}-${String(day)}`;
};

/**
 * H-262: nobody is woken by a reminder. Before 7h it goes at 21h of the evening before, after 21h
 * at 21h: always earlier than planned, never later than the visit.
 */
function awake(instant: Date, timezone: string | undefined): Date {
  if (!timezone) return instant;
  const { minuteOfDay: minutes } = localParts(instant, timezone);
  if (minutes >= WAKE_MINUTES && minutes <= QUIET_MINUTES) return instant;
  const back =
    minutes < WAKE_MINUTES ? minutes + MINUTES_PER_DAY - QUIET_MINUTES : minutes - QUIET_MINUTES;
  return new Date(instant.getTime() - back * MS_PER_MINUTE);
}

/** The confirmation goes now (unless the chat gave it); each reminder still ahead, earliest first. */
export function planMessages(input: PlanInput): PlannedMessage[] {
  const { startsAt, now, offsetsMinutes, riskOffsetMinutes, timezone } = input;
  const before = (offset: number) =>
    awake(new Date(startsAt.getTime() - offset * MS_PER_MINUTE), timezone);
  const ahead = (sendAt: Date) =>
    sendAt.getTime() > now.getTime() &&
    (!timezone || dayKey(sendAt, timezone) !== dayKey(now, timezone));
  const reminders = [...offsetsMinutes]
    .sort((a, b) => b - a)
    .map(before)
    .filter(ahead)
    .filter((sendAt, index, all) => sendAt.getTime() !== all[index - 1]?.getTime());
  // The extra one never doubles a reminder the tenant already sends around the same hour.
  const risk = (riskOffsetMinutes ? [before(riskOffsetMinutes)] : [])
    .filter(ahead)
    .filter((sendAt) => !reminders.some((one) => near(one, sendAt)));
  const confirmation =
    input.confirm === false ? [] : [{ kind: PlannedKind.confirmation, sequence: 0, sendAt: now }];
  return [
    ...confirmation,
    ...risk.map((sendAt) => ({ kind: PlannedKind.riskReminder, sequence: 0, sendAt })),
    ...reminders.map((sendAt, sequence) => ({ kind: PlannedKind.reminder, sequence, sendAt })),
  ];
}

const near = (a: Date, b: Date) =>
  Math.abs(a.getTime() - b.getTime()) < NEAR_MINUTES * MS_PER_MINUTE;
