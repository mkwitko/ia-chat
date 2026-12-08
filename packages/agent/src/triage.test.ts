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
      'a dor começou semana passada',
      'travou faz uns meses',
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

  // H-121: asking for a slot this week or month is no "since when".
  it('a slot asked for a week or a month is no answer', () => {
    for (const said of [
      'tem horário essa semana?',
      'vocês tem vaga esse mês?',
      'há vaga na próxima semana?',
      'tem dia de sábado?',
    ])
      expect(triageDone([patient(said)]), said).toBe(false);
  });

  it('"faz quanto tempo?" asked counts too', () => {
    expect(triageDone([reply('Faz quanto tempo que está assim?')])).toBe(true);
  });

  // H-122 (review item 11): a time span without a health word is no answer.
  it('"since when" about something else does not count', () => {
    for (const said of [
      'Faz três dias que tento contato',
      'Tem duas semanas que mandei o formulário',
      'A reunião foi semana passada',
    ])
      expect(triageDone([patient(said)]), said).toBe(false);
  });
});
