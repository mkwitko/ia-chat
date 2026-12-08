import { describe, expect, it } from 'vitest';
import { nameSaid, shouldAskName } from './contact-name.ts';

// H-118 (lab run 08/12/2026, C): a name the person never wrote was saved, and agendar ran
// before anyone asked the name.

describe('the name comes from the person (H-118)', () => {
  it('accepts a name the person wrote, accents and case aside', () => {
    expect(nameSaid('Márcia', ['meu nome é Marcia, não, Márcia com acento'])).toBe(true);
    expect(nameSaid('Matheus Silva', ['matheus', 'silva'])).toBe(true);
    expect(nameSaid('Lourdes Maria da Silva', ['Me chamo Lourdes Maria da Silva'])).toBe(true);
  });

  it('refuses a name the person did not write', () => {
    expect(nameSaid('Paulo', ['prefiro de tarde'])).toBe(false);
    expect(nameSaid('Gabriela Oliveira', ['as 16h fica otimo pra mim'])).toBe(false);
  });

  it('has nothing to refuse without the conversation text', () => {
    expect(nameSaid('Paulo', [])).toBe(true);
  });

  it('asks the name before booking only while nobody knows nor asked it', () => {
    const texts = { patient: ['pode fechar as 16h'], assistant: ['Tenho às 15h ou 16h.'] };
    expect(shouldAskName('Gabriela', { known: false, ...texts })).toBe(true);
    expect(shouldAskName('Gabriela', { known: true, ...texts })).toBe(false);
    const asked = { ...texts, assistant: ['Qual é seu nome completo?'] };
    expect(shouldAskName('Gabriela', { known: false, ...asked })).toBe(false);
    const told = { ...texts, patient: ['sou a Gabriela'] };
    expect(shouldAskName('Gabriela', { known: false, ...told })).toBe(false);
  });
});
