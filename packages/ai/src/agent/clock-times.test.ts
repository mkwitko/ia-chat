import { describe, expect, it } from 'vitest';
import { timesIn } from './clock-times.ts';

// H-185: the ways a time of day is written, as the validator and the unseen-time gate read them.

describe('timesIn', () => {
  it.each([
    ['às 9h, 15h30 ou 16:45', ['09:00', '15:30', '16:45']],
    ['9 da manhã', ['09:00']],
    ['3 da tarde', ['15:00']],
    ['8 da noite', ['20:00']],
    ['três da tarde', ['15:00']],
    ['às nove horas da manhã', ['09:00']],
    ['às 9 horas', ['09:00']],
    ['às nove horas', ['09:00']],
    ['15 horas', ['15:00']],
    ['às 15 horas', ['15:00']],
    ['3h da tarde', ['15:00']],
    ['meio-dia', ['12:00']],
    ['meio dia', ['12:00']],
    ['meia-noite', ['00:00']],
    ['quinta às nove da manhã ou às três da tarde', ['09:00', '15:00']],
  ])('%s', (text, times) => {
    expect(timesIn(text)).toEqual(times);
  });

  it('does not read durations or distances as times', () => {
    expect(timesIn('24 horas antes')).toEqual([]);
    expect(timesIn('a sessão dura 1 hora')).toEqual([]);
    expect(timesIn('com 15 horas de antecedência')).toEqual([]);
    expect(timesIn('são 3 sessões')).toEqual([]);
  });
});
