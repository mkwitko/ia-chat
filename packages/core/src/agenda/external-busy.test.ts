import { describe, expect, it } from 'vitest';
import { busyBlocks, busyOutsideOwn } from './external-busy.ts';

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

describe('busyBlocks', () => {
  const events = [
    { ...span(10, 11), id: 'e1', title: 'Dentista', color: '4' },
    { ...span(10, 11), id: 'e1', title: 'Dentista', color: '4' },
    { ...span(11, 12), id: 'e2', title: 'Reunião', color: null },
    { ...span(7, 9), id: 'e3', title: 'Academia', color: '2' },
    { ...span(14, 15), id: 'e4', title: 'Almoço', color: null },
  ];

  it('gives each event inside the busy time its own block, once, clipped to it', () => {
    expect(busyBlocks(span(8, 12), events)).toEqual([
      { ...span(10, 11), eventId: 'e1', title: 'Dentista', color: '4' },
      { ...span(11, 12), eventId: 'e2', title: 'Reunião', color: null },
      { ...span(8, 9), eventId: 'e3', title: 'Academia', color: '2' },
    ]);
  });

  it('keeps one untitled block when no event explains the busy time', () => {
    expect(busyBlocks(span(16, 17), events)).toEqual([
      { ...span(16, 17), title: null, eventId: null, color: null },
    ]);
  });
});
