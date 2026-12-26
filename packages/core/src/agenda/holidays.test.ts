import { expect, it } from 'vitest';
import { isNationalHoliday } from './holidays.ts';

const on = (day: string) => {
  const [year = 0, month = 0, date = 0] = day.split('-').map(Number);
  return isNationalHoliday({ year, month, day: date });
};

it('knows the fixed days and Good Friday, and nothing optional (H-255)', () => {
  for (const day of [
    '2027-01-01',
    '2027-11-20',
    '2027-12-25',
    '2027-03-26',
    '2028-04-14',
    '2029-03-30',
  ])
    expect(on(day), day).toBe(true);
  // Carnival, Easter Monday, Corpus Christi and an ordinary Monday.
  for (const day of ['2027-02-09', '2027-03-29', '2027-05-27', '2027-01-04'])
    expect(on(day), day).toBe(false);
});
