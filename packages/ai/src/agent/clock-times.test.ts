import { describe, expect, it } from 'vitest';
import { timeMatches, timesIn } from './clock-times.ts';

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

  it.each([
    ['às 15:30h', ['15:30']],
    ['às 16h45min', ['16:45']],
    ['às 11hs', ['11:00']],
    ['às 11hrs', ['11:00']],
    ['às 9 ou às 16', ['09:00', '16:00']],
    ['às 3 e meia da tarde', ['15:30']],
    ['3 e meia da tarde', ['15:30']],
    ['às tres da tarde', ['15:00']],
    ['meio-dia e meia', ['12:30']],
    ['meia-noite e meia', ['00:30']],
    ['12 da noite', ['00:00']],
    ['12h da noite', ['00:00']],
    ['12 da tarde', ['12:00']],
    ['às 9 e meia', ['09:30']],
  ])('reads %s', (text, times) => {
    expect(timesIn(text)).toEqual(times);
  });

  it('does not read a bare number after "às" that is a count', () => {
    expect(timesIn('atendo às 3 sessões')).toEqual([]);
    expect(timesIn('fica às 2 de março')).toEqual([]);
  });
});

describe('durations', () => {
  it.each([
    'A sessão de 1h',
    'Tem 1h',
    'Demora 1h',
    'Leva 1h30 de duração',
    'Dura 1h30',
    '1h30 de duração',
  ])('%s is no time', (text) => {
    expect(timeMatches(text)).toEqual([]);
  });

  it('keeps a time of day after "de" or "tem"', () => {
    const times = timeMatches('Atendo de 9h às 18h. Tem 15h livre.');
    expect(times.map(({ time }) => time)).toEqual(['09:00', '18:00', '15:00']);
  });
});
