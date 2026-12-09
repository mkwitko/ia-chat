import { describe, expect, it } from 'vitest';
import { paymentClaims } from './action-claims.ts';
import type { ToolFacts } from './facts.ts';

const waiting: ToolFacts = { cents: [], times: [], actions: [], links: [], depositWaiting: true };

describe('paymentClaims', () => {
  it('reads a denial inside the claim as no claim (FID-03 live run)', () => {
    expect(paymentClaims('Seu Pix ainda não foi confirmado por aqui.', waiting)).toEqual([]);
    expect(paymentClaims('O pagamento ainda não está confirmado.', waiting)).toEqual([]);
    expect(paymentClaims('O sinal ainda não foi identificado.', waiting)).toEqual([]);
  });

  it('still flags a payment said as received', () => {
    expect(paymentClaims('O Pix foi recebido!', waiting)).toHaveLength(1);
    expect(paymentClaims('Seu sinal já foi confirmado.', waiting)).toHaveLength(1);
  });
});
