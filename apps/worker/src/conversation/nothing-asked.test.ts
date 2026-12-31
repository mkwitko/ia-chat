import { describe, expect, it } from 'vitest';
import { nothingAsked } from './nothing-asked.ts';

describe('nothingAsked (H-304)', () => {
  it.each([
    'ok',
    'Ok, muito obrigada!',
    'Combinado 👍',
    '👍',
    'kkkk',
    'Tá bom, até mais',
    'Valeu dr',
  ])('closes the subject: %s', (text) => {
    expect(nothingAsked([text])).toBe(true);
  });

  it.each([
    'ok?',
    'bom dia',
    'sim',
    'Obrigada, quinta às 16',
    'ok, e o valor',
    'pode ser amanhã',
    'oi',
  ])('still waits for an answer: %s', (text) => {
    expect(nothingAsked([text])).toBe(false);
  });

  it('reads all the messages together, and a file alone asks nothing', () => {
    expect(nothingAsked(['obrigada', 'tem horário sexta'])).toBe(false);
    expect(nothingAsked([null])).toBe(true);
  });
});
