import { describe, expect, it } from 'vitest';
import { wrongDeadline } from './deadline-claims.ts';
import type { ToolFacts } from './facts.ts';

// H-178 (live run of 09/12, cancelamento-no-prazo): the replies below were sent for an
// appointment days away.

const facts = (...cancelWithin: boolean[]): ToolFacts => ({
  cents: [],
  times: [],
  actions: [],
  links: [],
  cancelWithin,
});

const LATE = [
  'Como o cancelamento está com menos de 24 horas de antecedência, o Dr. Rafael responde por aqui.',
  'O cancelamento do seu ajuste está fora do prazo mínimo de 24 horas; o Dr. Rafael vai responder.',
];

describe('a reply that contradicts the computed cancel deadline (H-178)', () => {
  it('blocks "menos de 24 horas" and "fora do prazo" when the listing says inside', () => {
    for (const text of LATE) expect(wrongDeadline(text, facts(true))).toBe(true);
  });

  it('blocks "dentro do prazo" when the listing says outside', () => {
    expect(wrongDeadline('Ainda está dentro do prazo, posso cancelar.', facts(false))).toBe(true);
  });

  it('lets the true statement and the negations through', () => {
    for (const text of LATE) expect(wrongDeadline(text, facts(false))).toBe(false);
    expect(wrongDeadline('Não está fora do prazo, posso cancelar.', facts(true))).toBe(false);
    expect(
      wrongDeadline('Confirma o cancelamento do ajuste de quinta, 07/01, às 16h?', facts(true)),
    ).toBe(false);
  });

  it('does nothing without a listing, or with a mix of appointments', () => {
    for (const text of LATE) expect(wrongDeadline(text, facts())).toBe(false);
    for (const text of LATE) expect(wrongDeadline(text, facts(true, false))).toBe(false);
  });
});
