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
  it('H-100: opens the intro with the time-of-day greeting, dropping the model own one', () => {
    const morning = { ...clinic, state: { firstMessage: true, greeting: 'Bom dia' } };
    expect(identified('Oi! Tenho quinta às 8h.', morning)).toBe(
      'Bom dia! Aqui é do consultório do Dr. Rafael Exemplo. Tenho quinta às 8h.',
    );
  });

  it('keeps a clinic reply that already says "do consultório do Dr." (lab batch 1)', () => {
    const text = 'Oi! Aqui é do consultório do Dr. Rafael Exemplo. A avaliação custa R$ 180,00.';
    expect(identified(text, clinic)).toBe(text);
  });

  it('H-94: opens the first reply with intro and welcome (one greeting), then the answer', () => {
    const welcomeMessage = 'Olá! Seja bem-vindo(a). Chegam até mim com dor.';
    const business = {
      paymentMethods: [],
      packages: [],
      team: [],
      otherPlaces: [],
      welcomeMessage,
    };
    const withWelcome = { ...clinic, profile: { ...clinic.profile, business } };
    expect(identified('Oi! Não atendemos às segundas.', withWelcome)).toBe(
      'Oi! Aqui é do consultório do Dr. Rafael Exemplo. Seja bem-vindo(a). Chegam até nós com dor.\n\nNão atendemos às segundas.',
    );
    const own = {
      ...withWelcome,
      profile: { ...withWelcome.profile, identity: Identity.professional },
    };
    expect(identified('Tenho quinta às 8h.', own)).toBe(`${welcomeMessage}\n\nTenho quinta às 8h.`);
    const booked = { ...withWelcome, state: { firstMessage: true, appointments: ['Ajuste'] } };
    expect(identified('Tenho quinta às 8h.', booked)).toBe(
      'Oi! Aqui é do consultório do Dr. Rafael Exemplo. Tenho quinta às 8h.',
    );
    // b5 `piloto-faltou`: missed last week, no future appointment, still not a newcomer.
    const returning = { ...withWelcome, state: { firstMessage: true, returning: true } };
    expect(identified('Tenho quinta às 8h.', returning)).toBe(
      'Oi! Aqui é do consultório do Dr. Rafael Exemplo. Tenho quinta às 8h.',
    );
  });

  it('adds the clinic intro when the reply has none', () => {
    expect(identified('Oi! Tenho quinta às 8h.', clinic)).toBe(
      'Oi! Aqui é do consultório do Dr. Rafael Exemplo. Tenho quinta às 8h.',
    );
  });
});
