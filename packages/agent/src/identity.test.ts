import { Identity } from '@app/ai';
import { describe, expect, it } from 'vitest';
import { identified } from './identity.ts';

const clinic = {
  profile: {
    identity: Identity.clinic,
    assistantName: 'Lia',
    professionalName: 'Dr. Rafael Exemplo',
  },
  state: { firstMessage: true },
};

describe('identified (spec 04, "Identificação")', () => {
  it('keeps a clinic reply that already says "do consultório do Dr." (lab batch 1)', () => {
    const text = 'Oi! Aqui é do consultório do Dr. Rafael Exemplo. A avaliação custa R$ 180,00.';
    expect(identified(text, clinic)).toBe(text);
  });

  it('adds the clinic intro when the reply has none', () => {
    expect(identified('Oi! Tenho quinta às 8h.', clinic)).toBe(
      'Oi! Aqui é do consultório de Dr. Rafael Exemplo. Tenho quinta às 8h.',
    );
  });
});
