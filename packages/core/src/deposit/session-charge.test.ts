import { describe, expect, it } from 'vitest';
import { crc16 } from './brcode.ts';
import { sessionChargeCode, sessionChargeText } from './session-charge.ts';

// H-107: the charge code is the deposit's BR Code with the charge id as reference.

const receiver = { key: 'pix@exemplo.com', receiverName: 'Clinica Exemplo', city: 'Sao Paulo' };

describe('session charge', () => {
  it('makes a valid BR Code with the amount and the id as reference', () => {
    const code = sessionChargeCode({
      receiver,
      amountCents: 18_000,
      chargeId: '0190-aaaa-bbbb',
    });
    expect(code).toContain('5406180.00');
    expect(code).toContain('0190aaaabbbb');
    expect(crc16(code.slice(0, -4))).toBe(code.slice(-4));
  });

  it('writes the sentence in reais and never promises a received payment', () => {
    const text = sessionChargeText({ description: 'Sessão', amountCents: 18_000 });
    expect(text).toContain('R$ 180,00');
    expect(text).not.toContain('recebemos');
  });
});
