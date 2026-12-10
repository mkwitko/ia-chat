import { Sensitivity } from '@app/core';
import { describe, expect, it } from 'vitest';
import { conditionalPrices } from './conditional-price.ts';
import { centsIn, validateReply, Violation, type ReplyRules } from './validate.ts';

// H-190: a price written only with a condition is said only if the patient mentioned it.

const SITE_WORD = 'site';
const FULL = 80_000;
const SITE = 79_000;
const PRICES = conditionalPrices(
  [
    { text: 'Pacote de 4 sessões', cents: FULL },
    { text: 'Pacote de 4 sessões para quem vem pelo site', cents: SITE },
    { text: 'Pacotes: 4 sessões por R$ 800,00; quem chega pelo site paga R$ 790,00 no de 4.' },
  ],
  centsIn,
);

const rules = (patientText: string): ReplyRules => ({
  catalogCents: [FULL, SITE],
  pricesForbidden: false,
  sensitivity: Sensitivity.health,
  forbiddenTerms: [],
  allowedTimes: [],
  conditionalPrices: PRICES,
  patientText,
  facts: { cents: [], times: [], actions: [], links: [] },
});

const REPLY = 'O pacote de 4 sessões fica R$ 800,00. Pelo site, R$ 790,00.';

describe('conditional price (H-190)', () => {
  it('reads the condition from the package name and the knowledge text', () => {
    expect(PRICES.map(({ cents }) => cents)).toEqual([SITE, SITE]);
    expect(PRICES.every(({ keyword }) => keyword === SITE_WORD)).toBe(true);
  });

  it('blocks the conditional price when the patient never mentioned the condition', () => {
    const asked = rules('Vocês têm pacote de sessões? Quanto fica?');
    expect(validateReply(REPLY, asked)).toEqual([Violation.unknownPrice]);
  });

  it('allows it when the patient says they came through the site', () => {
    expect(validateReply(REPLY, rules('vim pelo site, quanto fica o pacote?'))).toEqual([]);
  });

  it('allows it when the patient asks for it', () => {
    expect(validateReply(REPLY, rules('tem desconto pelo site? quanto fica?'))).toEqual([]);
  });

  it('keeps the unconditional price allowed', () => {
    const text = 'O pacote de 4 sessões fica R$ 800,00.';
    expect(validateReply(text, rules('quanto fica o pacote?'))).toEqual([]);
  });

  it('keeps an amount also written without a condition', () => {
    const items = [{ text: 'Sessão', cents: SITE }, { text: 'quem vem pelo site paga R$ 790,00' }];
    expect(conditionalPrices(items, centsIn)).toEqual([]);
  });
});
