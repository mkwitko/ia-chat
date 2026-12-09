import type { ChatMessage } from './parse-export.ts';

// Counts-only diagnostic over exported conversations (VEN-01). Every figure is an estimate from
// the file the visitor picked; no message text is returned.

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;
const MINUTES_PER_HOUR = 60;
const DAYS_PER_MONTH = 30;
export const SLOW_REPLY_HOURS = 2;
const TOP_WEEKDAYS = 3;
const HALF = 2;
const DIACRITICS = /\p{Diacritic}/gu;

/** Words that signal someone asking for a time or a booking (accent- and case-insensitive). */
export const BOOKING_KEYWORDS = [
  'horario',
  'marcar',
  'agendar',
  'agendamento',
  'vaga',
  'disponivel',
  'disponibilidade',
  'consulta',
  'sessao',
  'remarcar',
] as const;

export interface BusinessHours {
  /** Weekdays that open, 0 = Sunday. */
  days: readonly number[];
  startHour: number;
  endHour: number;
}

/** `Date#getUTCDay` numbering. */
export const Weekday = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
} as const;
const DEFAULT_OPEN = 8;
const DEFAULT_CLOSE = 18;

export const DEFAULT_HOURS: BusinessHours = {
  days: [Weekday.monday, Weekday.tuesday, Weekday.wednesday, Weekday.thursday, Weekday.friday],
  startHour: DEFAULT_OPEN,
  endHour: DEFAULT_CLOSE,
};

export interface Conversation {
  messages: readonly ChatMessage[];
}

export interface Diagnostic {
  firstAt: number;
  lastAt: number;
  periodDays: number;
  clientMessages: number;
  outsideHours: number;
  /** Null when no client message got an answer. */
  medianFirstReplyMinutes: number | null;
  bookingRequests: number;
  unansweredBookingRequests: number;
  unansweredBookingPerMonth: number;
  /** Weekdays (0 = Sunday) with the most client messages, busiest first. */
  busiestWeekdays: { weekday: number; messages: number }[];
}

interface Burst {
  startAt: number;
  repliedAt: number | null;
  booking: boolean;
}

const normalize = (text: string): string =>
  text.normalize('NFD').replace(DIACRITICS, '').toLowerCase();

export function asksForBooking(text: string): boolean {
  const plain = normalize(text);
  return BOOKING_KEYWORDS.some((word) => plain.includes(word));
}

export function isOutsideHours(at: number, hours: BusinessHours): boolean {
  const date = new Date(at);
  const hour = date.getUTCHours() + date.getUTCMinutes() / MINUTES_PER_HOUR;
  return !hours.days.includes(date.getUTCDay()) || hour < hours.startHour || hour >= hours.endHour;
}

/** A burst is the run of client messages until the owner writes; it waits from its first message. */
function burstsOf(messages: readonly ChatMessage[], owner: string): Burst[] {
  const bursts: Burst[] = [];
  let open: Burst | null = null;
  for (const message of messages) {
    if (message.author === owner) {
      if (open) open.repliedAt = message.at;
      open = null;
      continue;
    }
    if (!open) {
      open = { startAt: message.at, repliedAt: null, booking: false };
      bursts.push(open);
    }
    open.booking ||= asksForBooking(message.text);
  }
  return bursts;
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / HALF);
  const low = sorted[middle - 1] ?? 0;
  const high = sorted[middle] ?? 0;
  return sorted.length % HALF === 0 ? (low + high) / HALF : high;
}

const isSlow = ({ startAt, repliedAt }: Burst): boolean =>
  repliedAt === null || repliedAt - startAt > SLOW_REPLY_HOURS * MS_PER_HOUR;

function busiest(messages: readonly ChatMessage[]): Diagnostic['busiestWeekdays'] {
  const counts = new Map<number, number>();
  for (const { at } of messages) {
    const weekday = new Date(at).getUTCDay();
    counts.set(weekday, (counts.get(weekday) ?? 0) + 1);
  }
  return [...counts]
    .map(([weekday, count]) => ({ weekday, messages: count }))
    .sort((a, b) => b.messages - a.messages || a.weekday - b.weekday)
    .slice(0, TOP_WEEKDAYS);
}

export interface DiagnoseInput {
  conversations: readonly Conversation[];
  owner: string;
  hours: BusinessHours;
}

/** Null when the files hold no message at all. */
export function diagnose({ conversations, owner, hours }: DiagnoseInput): Diagnostic | null {
  const all = conversations.flatMap((conversation) => conversation.messages);
  if (all.length === 0) return null;
  const times = all.map((message) => message.at);
  const firstAt = times.reduce((a, b) => Math.min(a, b), Infinity);
  const lastAt = times.reduce((a, b) => Math.max(a, b), -Infinity);
  const periodDays = Math.max(1, Math.ceil((lastAt - firstAt) / MS_PER_DAY));
  const clientMessages = all.filter((message) => message.author !== owner);
  const bursts = conversations.flatMap((conversation) => burstsOf(conversation.messages, owner));
  const replyMinutes = bursts.flatMap(({ startAt, repliedAt }) =>
    repliedAt === null ? [] : [(repliedAt - startAt) / MS_PER_MINUTE],
  );
  const requests = bursts.filter((burst) => burst.booking);
  const unanswered = requests.filter(isSlow).length;
  return {
    firstAt,
    lastAt,
    periodDays,
    clientMessages: clientMessages.length,
    outsideHours: clientMessages.filter((message) => isOutsideHours(message.at, hours)).length,
    medianFirstReplyMinutes: median(replyMinutes),
    bookingRequests: requests.length,
    unansweredBookingRequests: unanswered,
    unansweredBookingPerMonth: (unanswered * DAYS_PER_MONTH) / periodDays,
    busiestWeekdays: busiest(clientMessages),
  };
}
