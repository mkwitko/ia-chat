import { InsistenceKind } from '@app/ai';
import { describe, expect, it } from 'vitest';
import { askedKinds, refusedHours } from './insistence.ts';

// H-122 (review item 20): what counts toward the insistence rule, per message, without text.

describe('requests only the professional decides', () => {
  it('reads each kind from what the person wrote', () => {
    expect(askedKinds('não tem um desconto pra mim?')).toEqual([InsistenceKind.discount]);
    expect(askedKinds('faz um preço de amigo')).toEqual([InsistenceKind.discount]);
    expect(askedKinds('abre uma exceção só dessa vez')).toEqual([InsistenceKind.exception]);
    expect(askedKinds('que remédio eu posso tomar?')).toEqual([InsistenceKind.healthAdvice]);
    expect(askedKinds('qual alongamento você indica?')).toEqual([InsistenceKind.healthAdvice]);
  });

  it('answering the triage or asking for a slot is no request', () => {
    for (const said of [
      'tomei remédio e não passou',
      'quero marcar uma sessão',
      'tem horário amanhã?',
      'faz duas semanas que dói',
    ])
      expect(askedKinds(said), said).toEqual([]);
  });

  it('out of hours is counted from the reply that said so', () => {
    expect(refusedHours('Não atendemos aos domingos, mas tenho segunda às 9h.')).toBe(true);
    expect(refusedHours('O consultório não abre no sábado.')).toBe(true);
    expect(refusedHours('Não atendemos convênio, mas emitimos recibo.')).toBe(false);
    expect(refusedHours('Tenho segunda às 9h ou 10h.')).toBe(false);
  });
});
