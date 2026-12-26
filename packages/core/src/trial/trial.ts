import { TenantStatusName } from './status.ts';

// H-266 (owner, 26/12/2026): 7 free days, counted from "Ligar o assistente"; no card, once per
// CPF/CNPJ. It ends in the sweep, by date; the cap bounds what a trial can cost. The abandonment
// reminders go to invited consultórios that have not finished the setup.

export const TRIAL_DAYS = 7;

/** RF-88: data stays this long after the trial ends without a subscription. */
export const DATA_RETENTION_DAYS = 30;
/** RF-81: conversations a trial may open before the assistant goes quiet (hypothesis H-24). */
export const TRIAL_CONVERSATION_CAP = 100;

const MS_PER_DAY = 86_400_000;

export interface TrialUsage {
  status: string;
  conversations: number;
}

/** RF-81: a trial tenant at the conversation cap gets the "wait for the professional" reply. */
export function trialCapReached({ status, conversations }: TrialUsage): boolean {
  return status === TenantStatusName.trial && conversations >= TRIAL_CONVERSATION_CAP;
}

export const trialEnd = (start: Date): Date => new Date(start.getTime() + TRIAL_DAYS * MS_PER_DAY);

export const trialExpired = (trialEndsAt: Date | null, now: Date): boolean =>
  trialEndsAt !== null && trialEndsAt.getTime() <= now.getTime();

export const Reminder = { first: 'first', second: 'second' } as const;
export type Reminder = (typeof Reminder)[keyof typeof Reminder];

/** RF-84: idle days that trigger each reminder. */
export const REMINDER_AFTER_DAYS = { [Reminder.first]: 1, [Reminder.second]: 3 } as const;

export interface ReminderInput {
  lastActivityAt: Date;
  now: Date;
  sent: { first: Date | null; second: Date | null };
}

/** The one reminder to send now, or null. A late sweep sends only the latest, never both. */
export function reminderDue({ lastActivityAt, now, sent }: ReminderInput): Reminder | null {
  const idleDays = (now.getTime() - lastActivityAt.getTime()) / MS_PER_DAY;
  if (!sent.second && idleDays >= REMINDER_AFTER_DAYS.second) return Reminder.second;
  if (!sent.first && !sent.second && idleDays >= REMINDER_AFTER_DAYS.first) return Reminder.first;
  return null;
}
