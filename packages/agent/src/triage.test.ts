import { describe, expect, it } from 'vitest';
import { triageDone } from './triage.ts';

const patient = (content: string) => ({ role: 'user', content });
const reply = (content: string) => ({ role: 'assistant', content });

describe('triage done (lab daily 08/12/2026, sintoma)', () => {
  it('reads since when from what the person said', () => {
    for (const said of [
      'to com dor no ciatico faz 1 semana, que alongamento eu faço?',
      'dói há três dias',
      'to com uma dor nas costas desde cedo',
      'começou semana passada',
      'já faz uns meses',
    ])
      expect(triageDone([patient(said)])).toBe(true);
  });

  it('counts the question already asked once', () => {
    expect(triageDone([patient('quero marcar'), reply('O que incomoda e há quanto tempo?')])).toBe(
      true,
    );
  });

  it('stays open while nobody told nor asked since when', () => {
    expect(triageDone([patient('tem horário hoje? to com dor nas costas')])).toBe(false);
    expect(triageDone([patient('tem um horário amanhã?'), reply('Tenho 9h ou 14h.')])).toBe(false);
  });
});
