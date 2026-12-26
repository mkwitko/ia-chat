import { addDays, type LocalDate } from './zoned.ts';

// H-255: Brazil's national holidays (Lei 662/1949, Lei 6.802/1980, Lei 14.759/2023) and Good
// Friday. State, city and optional days (Carnival, Corpus Christi) stay with the professional.

const FIXED = new Set(['1-1', '4-21', '5-1', '9-7', '10-12', '11-2', '11-15', '11-20', '12-25']);
const GOOD_FRIDAY_FROM_EASTER = -2;

/* eslint-disable @typescript-eslint/no-magic-numbers -- the constants are the algorithm */
/** Gregorian Easter (Meeus/Jones/Butcher). */
function easter(year: number): LocalDate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return { year, month: Math.floor(n / 31), day: (n % 31) + 1 };
}
/* eslint-enable @typescript-eslint/no-magic-numbers */

export function isNationalHoliday(date: LocalDate): boolean {
  if (FIXED.has(`${String(date.month)}-${String(date.day)}`)) return true;
  const friday = addDays(easter(date.year), GOOD_FRIDAY_FROM_EASTER);
  return friday.month === date.month && friday.day === date.day;
}
