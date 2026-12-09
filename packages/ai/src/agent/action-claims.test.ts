import { describe, expect, it } from 'vitest';
import { paymentClaims } from './action-claims.ts';

describe('paymentClaims (H-154: the assistant never says a payment was received)', () => {
  it('reads a denial inside the claim as no claim (FID-03 live run)', () => {
    expect(paymentClaims('Seu Pix ainda não foi confirmado por aqui.')).toEqual([]);
    expect(paymentClaims('O pagamento ainda não está confirmado.')).toEqual([]);
  });

  it('flags a payment said as received', () => {
    expect(paymentClaims('O Pix foi recebido!')).toHaveLength(1);
    expect(paymentClaims('Pagamento confirmado, obrigada!')).toHaveLength(1);
  });
});
