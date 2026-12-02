import { describe, expect, it } from 'vitest';
import { busyOutsideOwn, busyTitle } from './external-busy.ts';

const at = (hour: number) => new Date(Date.UTC(2027, 0, 4, hour));
const span = (start: number, end: number) => ({ start: at(start), end: at(end) });

describe('busyOutsideOwn', () => {
  it('keeps a meeting that touches none of our appointments', () => {
    expect(busyOutsideOwn([span(8, 9)], [span(10, 11)])).toEqual([span(8, 9)]);
  });

  it('drops the busy time that is exactly our appointment', () => {
    expect(busyOutsideOwn([span(10, 11)], [span(10, 11)])).toEqual([]);
  });

  it('keeps the meeting Google merged with our appointment next to it', () => {
    expect(busyOutsideOwn([span(8, 11)], [span(10, 11)])).toEqual([span(8, 10)]);
    expect(busyOutsideOwn([span(10, 12)], [span(10, 11)])).toEqual([span(11, 12)]);
  });

  it('splits a long block around appointments in the middle, oldest first', () => {
    expect(busyOutsideOwn([span(14, 15), span(8, 13)], [span(11, 12), span(9, 10)])).toEqual([
      span(8, 9),
      span(10, 11),
      span(12, 13),
      span(14, 15),
    ]);
  });

  it('without our appointments, returns the busy times as they are', () => {
    expect(busyOutsideOwn([span(8, 9)], [])).toEqual([span(8, 9)]);
  });
});

describe('busyTitle', () => {
  const events = [
    { ...span(8, 9), title: 'Dentista' },
    { ...span(8, 9), title: 'Dentista' },
    { ...span(9, 10), title: 'Reunião' },
    { ...span(14, 15), title: 'Academia' },
  ];

  it('joins the titles of the events inside the busy time, once each', () => {
    expect(busyTitle(span(8, 10), events)).toBe('Dentista · Reunião');
  });

  it('is empty when nothing titled overlaps', () => {
    expect(busyTitle(span(11, 12), events)).toBe('');
  });
});
