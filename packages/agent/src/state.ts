import type { AgentPreferences, AgentState, InsistenceCounts } from '@app/ai';
import { greetingAt, todayLine, type HoursRule } from './hours.ts';

const DATE_TIME: Intl.DateTimeFormatOptions = {
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
};
const LOCALE = 'pt-BR';

export interface StateSources {
  now: Date;
  timezone: string;
  contactName: string | undefined;
  firstMessage: boolean;
  summary: string | null;
  /** H-70: closed now and the owner chose to only promise the next business day. */
  nextDayOnly?: boolean;
  /** H-78: chunks of the owner's material picked for this turn (`loadReference`). */
  reference?: readonly string[];
  /** H-80: the contact's preferences set by the owner. */
  preferences?: AgentPreferences;
  /** H-94: the contact has an appointment on file, past ones too (no welcome for them). */
  returning?: boolean;
  /** H-95: an earlier reply of this conversation already asked for the e-mail. */
  emailAsked?: boolean;
  /** H-99: an earlier reply of this conversation already asked for the full name. */
  nameAsked?: boolean;
  /** Lab daily 08/12/2026: the person said since when, or a reply asked it (`triageDone`). */
  triageDone?: boolean;
  /** H-122: requests only the professional decides, counted per conversation. */
  insistence?: InsistenceCounts;
  /** H-110: pre-registration fields (in words) the assistant may ask after the booking. */
  preregistration?: readonly string[];
  /** H-99: the professional's weekly rules, for today's opening hours (todayLine). */
  hours?: readonly HoursRule[];
  /** Future live appointments and this conversation's committed actions (`loadCommitted`). */
  committed?: {
    appointments: readonly string[];
    done: readonly string[];
    offers?: readonly string[];
  };
}

export function buildState({
  now,
  timezone,
  contactName,
  firstMessage,
  summary,
  nextDayOnly = false,
  reference = [],
  preferences,
  returning = false,
  emailAsked = false,
  nameAsked = false,
  triageDone = false,
  insistence = {},
  preregistration = [],
  hours = [],
  committed = { appointments: [], done: [] },
}: StateSources): AgentState {
  const today = todayLine(hours, now, timezone);
  return {
    now: now.toLocaleString(LOCALE, { ...DATE_TIME, timeZone: timezone }),
    contactName,
    appointments: committed.appointments,
    done: committed.done,
    ...(committed.offers?.length ? { offers: committed.offers } : {}),
    firstMessage,
    ...(firstMessage ? { greeting: greetingAt(now, timezone) } : {}),
    summary: summary ?? undefined,
    nextDayOnly,
    reference,
    ...(preferences ? { preferences } : {}),
    ...(returning ? { returning } : {}),
    ...(emailAsked ? { emailAsked } : {}),
    ...(nameAsked ? { nameAsked } : {}),
    ...(triageDone ? { triageDone } : {}),
    ...(Object.keys(insistence).length ? { insistence } : {}),
    ...(preregistration.length ? { preregistration } : {}),
    ...(today ? { today } : {}),
  };
}
