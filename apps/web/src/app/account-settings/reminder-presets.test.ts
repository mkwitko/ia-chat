import { describe, expect, it } from 'vitest';
import { offsetLabel, reminderChoices, toggleOffset } from './reminder-presets';

const WEEK = 10_080;
const DAY = 1_440;
const TWO_HOURS = 120;
const HOUR = 60;

describe('toggleOffset', () => {
  it('adds a reminder and keeps them earliest first', () => {
    expect(toggleOffset([TWO_HOURS], WEEK)).toEqual([WEEK, TWO_HOURS]);
  });

  it('removes a reminder that is on', () => {
    expect(toggleOffset([DAY, TWO_HOURS], DAY)).toEqual([TWO_HOURS]);
  });

  it('does not add a fourth', () => {
    expect(toggleOffset([WEEK, DAY, TWO_HOURS], HOUR)).toEqual([WEEK, DAY, TWO_HOURS]);
  });
});

describe('reminderChoices', () => {
  it('lists the presets and keeps a saved time that is not one of them', () => {
    const choices = reminderChoices([DAY, 180]);
    expect(choices.map((choice) => choice.minutes)).toEqual([
      WEEK,
      2880,
      DAY,
      180,
      TWO_HOURS,
      HOUR,
    ]);
    expect(choices.filter((choice) => choice.on).map((choice) => choice.minutes)).toEqual([
      DAY,
      180,
    ]);
  });
});

describe('offsetLabel', () => {
  it('says the time in plain words', () => {
    expect(offsetLabel(WEEK)).toBe('1 semana antes');
    expect(offsetLabel(2880)).toBe('2 dias antes');
    expect(offsetLabel(DAY)).toBe('1 dia antes');
    expect(offsetLabel(HOUR)).toBe('1 hora antes');
    expect(offsetLabel(90)).toBe('1h30 antes');
    expect(offsetLabel(30)).toBe('30 minutos antes');
  });
});
