import { describe, expect, it } from 'vitest';
import { OutsideHours } from '@app/core';
import {
  cancellationText,
  Greeting,
  greetingAt,
  hoursLines,
  nextDayOnly,
  todayLine,
  withinHours,
} from './hours.ts';

describe('greetingAt (H-100)', () => {
  it('greets by the local clock: morning from 5h, afternoon from 12h, night from 18h', () => {
    const zone = 'America/Sao_Paulo';
    expect(greetingAt(new Date('2027-01-05T11:30:00Z'), zone)).toBe(Greeting.morning);
    expect(greetingAt(new Date('2027-01-05T15:00:00Z'), zone)).toBe(Greeting.afternoon);
    expect(greetingAt(new Date('2027-01-05T21:00:00Z'), zone)).toBe(Greeting.night);
    expect(greetingAt(new Date('2027-01-05T06:59:00Z'), zone)).toBe(Greeting.night);
  });
});

const at = (hhmm: string) => new Date(`1970-01-01T${hhmm}:00Z`);

describe('hoursLines', () => {
  it('lists each open weekday, Monday first, with its windows in order', () => {
    expect(
      hoursLines([
        { weekday: 1, startTime: at('14:00'), endTime: at('18:00') },
        { weekday: 1, startTime: at('09:00'), endTime: at('12:00') },
        { weekday: 6, startTime: at('08:00'), endTime: at('12:00') },
        { weekday: 3, startTime: at('09:00'), endTime: at('12:00') },
      ]),
    ).toEqual([
      'Segunda: 09:00 às 12:00 e 14:00 às 18:00',
      'Quarta: 09:00 às 12:00',
      'Sábado: 08:00 às 12:00',
      'Nos outros dias não há horários para marcar.',
    ]);
  });

  it('says nothing when no rule exists (the assistant hands off instead of guessing)', () => {
    expect(hoursLines([])).toEqual([]);
  });
});

describe('cancellationText', () => {
  it('states the notice in hours or days', () => {
    expect(cancellationText(1440)).toBe(
      'Cancelamento ou remarcação com pelo menos 24 horas de antecedência.',
    );
    expect(cancellationText(120)).toBe(
      'Cancelamento ou remarcação com pelo menos 2 horas de antecedência.',
    );
    expect(cancellationText(0)).toBeUndefined();
  });

  it('gives moving a visit its own notice (H-292)', () => {
    const text = cancellationText(1440, 120);
    expect(text).toContain('Cancelamento com pelo menos 24 horas de antecedência.');
    expect(text).toContain('Remarcação com pelo menos 2 horas de antecedência.');
    expect(cancellationText(1440, 0)).toContain('Remarcação a qualquer momento antes do horário.');
    expect(cancellationText(120, 120)).toBe(cancellationText(120));
  });
});

describe('outside the business hours (H-70)', () => {
  const rules = [{ weekday: 1, startTime: at('09:00'), endTime: at('18:00') }];
  const zone = 'America/Sao_Paulo';
  // 2026-12-07 is a Monday; Sao Paulo is UTC-3.
  const monday = (utc: string) => new Date(`2026-12-07T${utc}:00Z`);

  it('tells open from closed in the clinic time zone', () => {
    expect(withinHours(rules, monday('15:00'), zone)).toBe(true); // 12:00 local
    expect(withinHours(rules, monday('22:00'), zone)).toBe(false); // 19:00 local
    expect(withinHours(rules, monday('11:00'), zone)).toBe(false); // 08:00 local
    expect(withinHours(rules, new Date('2026-12-08T15:00:00Z'), zone)).toBe(false); // Tuesday
  });

  it('holds the agenda back only when chosen, closed and the hours are known', () => {
    const next = {
      outsideHours: OutsideHours.nextBusinessDay,
      availability: rules,
      timezone: zone,
    };
    expect(nextDayOnly(next, monday('22:00'))).toBe(true);
    expect(nextDayOnly(next, monday('15:00'))).toBe(false);
    expect(nextDayOnly({ ...next, outsideHours: OutsideHours.normal }, monday('22:00'))).toBe(
      false,
    );
    expect(nextDayOnly({ ...next, availability: [] }, monday('22:00'))).toBe(false);
  });
});

describe('todayLine (H-99)', () => {
  const tuesday = [{ weekday: 2, startTime: at('07:00'), endTime: at('20:00') }];
  const zone = 'America/Sao_Paulo';

  it("states today's hours in the clinic's time zone, open or closed", () => {
    // 05/01/2027 08:30 in São Paulo is a Tuesday; 02:30 UTC that day is still Monday there.
    const open = todayLine(tuesday, new Date('2027-01-05T11:30:00Z'), zone);
    expect(open).toMatch(/^Hoje \(terça\) há atendimento das 07:00 às 20:00\./);
    expect(todayLine(tuesday, new Date('2027-01-05T02:30:00Z'), zone)).toBe(
      'Hoje (segunda) não há horários para marcar.',
    );
    expect(todayLine([], new Date('2027-01-05T11:30:00Z'), zone)).toBeUndefined();
  });
});
