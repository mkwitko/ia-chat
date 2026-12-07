// Spec 04, "Validação da saída": the clock times of a text, as the validator reads them.

// "15h", "15h30", "16:30": hours, a colon or "h", optional minutes.
const TIME = /(\d{1,2})[:h](\d{0,2})\b/gi;
const LAST_HOUR = 23;
const PAD = 2;

/** Every time of day written in a text, as HH:MM. Also used to allow the profile's own times. */
export function timesIn(text: string): string[] {
  return timeMatches(text).map(({ time }) => time);
}

export function timeMatches(text: string) {
  return [...text.matchAll(TIME)]
    .map(({ 1: hours = '', 2: minutes = '', index }) => ({
      hours: Number(hours),
      minutes: minutes.padEnd(PAD, '0'),
      index,
    }))
    .filter(({ hours }) => hours <= LAST_HOUR)
    .map(({ hours, minutes, index }) => ({
      time: `${String(hours).padStart(PAD, '0')}:${minutes}`,
      index,
    }));
}
