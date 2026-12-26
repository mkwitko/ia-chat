import { backed, type FoundClaim } from './claims.ts';
import { timeMatches } from './clock-times.ts';
import type { ReplyRules } from './validate.ts';
import { Violation } from './violations.ts';

// H-256: "quinta às 15h" when 15h was offered only on Friday: H-95 written without the date. Only
// logged for now: names in `turns.violations` say how often it is right before it blocks anything.

const WEEKDAY =
  /(?<!\p{L})(domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado)(?:-feira)?(?!\p{L})/giu;
const WEEKDAYS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const SENTENCE = /[^.!?\n]+/g;
const DATED = /\d{1,2}\/\d{1,2}/;
/** Opening hours ("quinta das 8h às 18h") are no slot. */
const RANGE = /(?<!\p{L})d[ae]s?\s+\d/iu;
const SLOT = /^(\d{2})\/(\d{2}) (\d{2}:\d{2})$/;
const YEAR = /\b(20\d{2})\b/;
const MONTH_IN_DATE = /\/(\d{2})\/20\d{2}/;
const ACCENTS = /[\u0300-\u036f]/g;

const plain = (word: string) => word.normalize('NFD').replace(ACCENTS, '').toLowerCase();

/** "4 15:00" (weekday and time) of a "DD/MM HH:MM"; the year comes from the state's clock. */
function weekdayOfSlot(slot: string, now: string): string | null {
  const [, day, month, time] = SLOT.exec(slot) ?? [];
  const year = YEAR.exec(now)?.[1];
  const current = Number(MONTH_IN_DATE.exec(now)?.[1]);
  if (!day || !month || !time || !year) return null;
  const inYear = Number(month) < current ? Number(year) + 1 : Number(year);
  const weekday = new Date(Date.UTC(inYear, Number(month) - 1, Number(day))).getUTCDay();
  return `${String(weekday)} ${time}`;
}

const timeOf = (slot: string) => slot.slice(slot.indexOf(' ') + 1);

/** True when a weekday is written with a time that the sources hold only on other days. */
function wrongWeekday(text: string, known: readonly string[], now: string): boolean {
  const slots = new Set(
    known.map((slot) => weekdayOfSlot(slot, now)).filter((one) => one !== null),
  );
  const times = new Set(known.map(timeOf));
  if (slots.size === 0) return false;
  return (text.match(SENTENCE) ?? []).some((sentence) => {
    if (DATED.test(sentence) || RANGE.test(sentence)) return false;
    const days = [...sentence.matchAll(WEEKDAY)];
    return timeMatches(sentence).some(({ time, index }) => {
      const day = days.findLast((one) => one.index < index)?.[1];
      return (
        day !== undefined &&
        times.has(time) &&
        !slots.has(`${String(WEEKDAYS.indexOf(plain(day)))} ${time}`)
      );
    });
  });
}

/** The same as a claim; it is only logged (`ADVISORY`). */
export function weekdayClaims(
  text: string,
  { knownSlots = [], facts, now = '' }: Pick<ReplyRules, 'knownSlots' | 'facts' | 'now'>,
): FoundClaim[] {
  const wrong = wrongWeekday(text, [...knownSlots, ...(facts.slots ?? [])], now);
  return wrong ? [backed(Violation.wrongWeekday, '', false)] : [];
}
