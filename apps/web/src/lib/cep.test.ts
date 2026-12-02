import { describe, expect, it } from 'vitest';
import { formatCepAddress, maskCep } from './cep';

describe('cep', () => {
  it('masks as the user types', () => {
    expect(maskCep('80')).toBe('80');
    expect(maskCep('800100')).toBe('80010-0');
    expect(maskCep('80010-000x9')).toBe('80010-000');
  });

  it('formats the found address and skips empty parts', () => {
    const found = { logradouro: 'Rua XV', bairro: 'Centro', localidade: 'Curitiba', uf: 'PR' };
    expect(formatCepAddress(found, '80010000')).toBe(
      'Rua XV, Centro, Curitiba - PR, CEP 80010-000',
    );
    expect(formatCepAddress({ ...found, logradouro: '', bairro: '' }, '84990000')).toBe(
      'Curitiba - PR, CEP 84990-000',
    );
  });
});
