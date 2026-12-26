import { expect, it } from 'vitest';
import { whatsappText } from './reply-text.ts';

it('drops the history mark, markdown bold and headings (H-244)', () => {
  expect(whatsappText('[o profissional respondeu] Pode vir amanhã.')).toBe('Pode vir amanhã.');
  expect(whatsappText('# Valores\n**Avaliação**: R$ 180,00')).toBe(
    'Valores\n*Avaliação*: R$ 180,00',
  );
  expect(whatsappText('Tenho *15h* ou 16h')).toBe('Tenho *15h* ou 16h');
});
