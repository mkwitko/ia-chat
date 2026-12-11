import { Sensitivity } from '@app/core';
import { describe, expect, it } from 'vitest';
import { patientTimesIn } from './spoken-times.ts';
import { validateReply, Violation, type ReplyRules } from './validate.ts';

const ASKED = 'nossa nenhum mais tarde? tipo umas 3 ou 4 da tarde n tem?';

const rules: ReplyRules = {
  catalogCents: [],
  pricesForbidden: false,
  sensitivity: Sensitivity.health,
  forbiddenTerms: [],
  allowedTimes: ['12:00'],
  patientTimes: patientTimesIn(ASKED),
  facts: { cents: [], times: [], actions: [], links: [] },
};

describe('patient times written in words (H-91)', () => {
  it('reads afternoon and evening hours without "h"', () => {
    expect(patientTimesIn(ASKED)).toEqual(['15:00', '16:00']);
    expect(patientTimesIn('às 7 da noite, ou 18h')).toEqual(['18:00', '19:00']);
    expect(patientTimesIn('meio dia, 12 da tarde')).toEqual(['12:00']);
    expect(patientTimesIn('quero de manhã')).toEqual([]);
    expect(patientTimesIn('umas tres da tarde')).toEqual(['15:00']);
    expect(patientTimesIn('umas duas ou três da tarde')).toEqual(['14:00', '15:00']);
  });

  it('lets the reply deny them, never offer them (fixture piloto-pacote)', () => {
    const denied = 'Consultei novamente e não há opções às 15h ou 16h; tenho às 12h.';
    expect(validateReply(denied, rules)).toEqual([]);
    expect(validateReply('Tenho às 15h, serve?', rules)).toEqual([Violation.unknownTime]);
  });
});
