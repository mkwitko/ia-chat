import { Sensitivity } from '@app/core';
import { describe, expect, it } from 'vitest';
import { validateReply, Violation, type ReplyRules } from './validate.ts';

// H-151 (FID-03 finding): "na quinta tenho às 9h e às 15h" went out although this turn's
// consultar_horarios returned 8h and 14h: the opening hours and an earlier offer backed 9h, 15h.

const consulted = { cents: [], times: ['08:00', '14:00'], actions: [], links: [] };
const rules = (overrides: Partial<ReplyRules> = {}): ReplyRules => ({
  catalogCents: [],
  pricesForbidden: false,
  sensitivity: Sensitivity.health,
  forbiddenTerms: [],
  // Opening hours "segunda a sexta, 9h às 18h" and an earlier offer of 15h.
  allowedTimes: ['09:00', '18:00', '15:00'],
  offeredTimes: ['15:00'],
  facts: { ...consulted, tools: ['consultar_horarios'] },
  ...overrides,
});

describe('a time offered after a consult must be one it returned (H-151)', () => {
  it('blocks times the consult of this turn did not return', () => {
    expect(validateReply('Na quinta tenho às 9h e às 15h. Qual fica melhor?', rules())).toEqual([
      Violation.unknownTime,
    ]);
    expect(validateReply('Tem vaga às 9h na quinta.', rules())).toEqual([Violation.unknownTime]);
  });

  it('lets the returned times, the hours, the patient’s time and denials through', () => {
    for (const text of [
      'Na quinta tenho às 8h e às 14h. Qual fica melhor?',
      'Atendemos das 9h às 18h. Na quinta tenho às 8h e às 14h.',
      'Às 9h não tenho, mas às 8h e às 14h sim.',
      'A avaliação dura 1h; tenho às 8h ou às 14h.',
    ])
      expect(validateReply(text, rules()), text).toEqual([]);
    const asked = rules({ patientTimes: ['09:00'] });
    expect(validateReply('Tenho às 9h na quinta, como você pediu.', asked)).toEqual([]);
  });

  it('changes nothing when no consult ran in the turn', () => {
    const none = rules({ facts: { cents: [], times: [], actions: [], links: [] } });
    expect(validateReply('Na quinta tenho às 15h.', none)).toEqual([]);
  });
});
