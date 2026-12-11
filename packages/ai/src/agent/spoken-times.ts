import { SPOKEN_HOURS, timesIn } from './validate.ts';

// H-91: hours the patient wrote in words ("umas 3 ou 4 da tarde", "às 7 da noite") have no "h"
// or colon, so the reply that denied them ("não há às 15h ou 16h") was blocked as an invented
// time (lab fixture piloto-pacote). Only the patient's side reads them: they are allowed just in
// a clause that denies or checks the time (validate.ts).

const AFTERNOON = /d[ae]\s+(?:tarde|noite)/giu;
// "3 ou 4", "duas ou tres": digits or the hour in words, accented or not.
const HOUR = new RegExp(
  `(?<!\\p{L})(?:\\d{1,2}|${Object.keys(SPOKEN_HOURS).join('|')})(?!\\p{L})`,
  'giu',
);
const LOOKBEHIND = 20;
const NOON = 12;
const PAD = 2;
const ON_THE_HOUR = ':00';

const afternoon = (hour: number): string =>
  `${String(hour === NOON ? hour : hour + NOON).padStart(PAD, '0')}${ON_THE_HOUR}`;

/** Times in the patient's text: written ones ("15h") and afternoon or evening hours in words. */
export function patientTimesIn(text: string): string[] {
  const spoken = [...text.matchAll(AFTERNOON)].flatMap(({ index }) =>
    [...text.slice(Math.max(0, index - LOOKBEHIND), index).matchAll(HOUR)]
      .map(([hour]) => SPOKEN_HOURS[hour.toLowerCase()] ?? Number(hour))
      .filter((hour) => hour >= 1 && hour <= NOON)
      .map(afternoon),
  );
  // H-185: timesIn reads "4 da tarde" too; the earlier hours before it ("3 ou 4") stay here.
  return [...new Set([...timesIn(text), ...spoken])].sort((a, b) => a.localeCompare(b));
}
