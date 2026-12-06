// Lab batch 6 (H-95): "neste sábado, 9/1, às 8h" passed the time check because 8h was offered on
// other days (16/01). A day written with a time must be a slot some source holds: the tools of
// this turn, the agenda state, earlier replies. Each time pairs with the nearest day before it in
// the same sentence ("terça, 05/01, às 11h ou 15h; quarta, 06/01, às 10h").

const DAY = /\b(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?\b/g;
const TIME = /\b(\d{1,2})(?::(\d{2})|h(\d{2})?)(?!\w)/gi;
const SENTENCE = /[^.!?\n]+/g;
const ISO_SLOT = /(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;
const LAST_HOUR = 23;
const LAST_DAY = 31;
const LAST_MONTH = 12;
const PAD = 2;
const ZERO = '0';

const two = (value: string | number) => String(value).padStart(PAD, ZERO);

/** "16/01 08:00" for each day-and-time pair written in a text. */
export function datedSlotsIn(text: string): string[] {
  return datedMatches(text).map(({ slot }) => slot);
}

interface DatedMatch {
  slot: string;
  /** "08:00", and where the time is in the text. */
  time: string;
  index: number;
}

function datedMatches(text: string): DatedMatch[] {
  return [...text.matchAll(SENTENCE)].flatMap(({ 0: sentence, index }) =>
    sentencePairs(sentence).map((pair) => ({ ...pair, index: pair.index + index })),
  );
}

/** "16/01 08:00" from a tool's local ISO time ("2027-01-16T08:00:00-03:00"); null otherwise. */
export function slotOfIso(value: string): string | null {
  const match = ISO_SLOT.exec(value);
  if (!match) return null;
  const [, , month = '', day = '', hours = '', minutes = ''] = match;
  return `${day}/${month} ${hours}:${minutes}`;
}

/**
 * A day-and-time pair in the reply that no source holds. `excused`: the validator's own exception
 * for a time the patient asked for, in a clause that denies or checks it ("não há às 16h").
 */
export function unknownSlots(
  text: string,
  known: readonly string[],
  excused: (time: string, index: number) => boolean = () => false,
): string[] {
  const allowed = new Set(known);
  return datedMatches(text)
    .filter(({ slot, time, index }) => !allowed.has(slot) && !excused(time, index))
    .map(({ slot }) => slot);
}

function sentencePairs(sentence: string): DatedMatch[] {
  const days = [...sentence.matchAll(DAY)]
    .map(({ 1: day = '', 2: month = '', index }) => ({
      day: Number(day),
      month: Number(month),
      index,
    }))
    .filter(({ day, month }) => day >= 1 && day <= LAST_DAY && month >= 1 && month <= LAST_MONTH);
  const dayAt = (index: number) => days.filter((item) => item.index < index).at(-1);
  return [...sentence.matchAll(TIME)].flatMap(({ 1: hours = '', 2: colon, 3: suffix, index }) => {
    const day = dayAt(index);
    if (!day || Number(hours) > LAST_HOUR) return [];
    const time = `${two(hours)}:${two(colon ?? suffix ?? ZERO)}`;
    return [{ slot: `${two(day.day)}/${two(day.month)} ${time}`, time, index }];
  });
}
