import { describe, expect, it } from 'vitest';
import { anonymize, Placeholder } from './anonymize.ts';

// H-70 (LGPD). Fictitious data only.

const out = (text: string, names: string[] = []) => anonymize(text, names);

describe('anonymize', () => {
  it('replaces the known contact names, whole words only, with or without accents and case', () => {
    expect(out('Oi Ana, tudo bem? A Joana chegou.', ['Ana Souza'])).toBe(
      'Oi [nome], tudo bem? A Joana chegou.',
    );
    expect(out('Obrigada, SOUZA!', ['Ana Souza'])).toBe('Obrigada, [nome]!');
    expect(out('Oi José', ['jose'])).toBe('Oi José'); // no fuzzy matching: only the known name
    expect(out('Oi Zé (João Ré)', ['João Ré'])).toBe('Oi Zé ([nome])');
  });

  it('replaces e-mail, CPF, phone and money', () => {
    expect(out('Escreva para ana@exemplo.com.br')).toBe('Escreva para [email]');
    expect(out('CPF 123.456.789-09')).toBe('CPF [cpf]');
    expect(out('Meu número: (11) 91234-5678')).toBe('Meu número: [telefone]');
    expect(out('Chama no +55 11 91234-5678')).toBe('Chama no [telefone]');
    expect(out('A sessão sai R$ 180,00 ou 150 reais')).toBe('A sessão sai [valor] ou [valor]');
  });

  it('replaces dates, times and addresses', () => {
    expect(out('Te espero dia 12 às 15h30')).toBe('Te espero [data] às [hora]');
    expect(out('Fica combinado 03/12/2026 às 16:30')).toBe('Fica combinado [data] às [hora]');
    expect(out('Até 5 de dezembro, às 9 horas')).toBe('Até [data], às [hora]');
    expect(out('Moro na Rua das Flores, 120')).toBe('Moro na [endereço]');
    expect(out('CEP 01310-100')).toBe('CEP [endereço]');
  });

  it('keeps ordinary text and works without names', () => {
    expect(out('Bom dia! Posso ajudar?')).toBe('Bom dia! Posso ajudar?');
    expect(out('Combinado, até logo')).toBe('Combinado, até logo');
  });

  it('keeps the kinds asked to stay (prices and times for the eval golden set)', () => {
    const text = 'Ana, fica R$ 180 às 15h, tel 11 98765-4321';
    expect(anonymize(text, ['Ana'], [Placeholder.money, Placeholder.time])).toBe(
      '[nome], fica R$ 180 às 15h, tel [telefone]',
    );
  });

  it('is idempotent: placeholders are not read as data again', () => {
    const once = out('Oi Ana, dia 12 às 15h, R$ 100', ['Ana']);
    expect(out(once, ['Ana'])).toBe(once);
  });
});
