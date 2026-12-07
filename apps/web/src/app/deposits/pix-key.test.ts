import { describe, expect, it } from 'vitest';
import { PixKind, displayKey, keyToSend, kindOfStored, maskKey } from './pix-key';

describe('pix key', () => {
  it('masks by the chosen kind', () => {
    expect(maskKey(PixKind.cpf, '12345678901')).toBe('123.456.789-01');
    expect(maskKey(PixKind.cnpj, '123456780001')).toBe('12.345.678/0001');
    expect(maskKey(PixKind.phone, '11912345678')).toBe('(11) 91234-5678');
  });

  it('sends a phone with +55 and the rest as shown', () => {
    expect(keyToSend(PixKind.phone, '(11) 91234-5678')).toBe('+5511912345678');
    expect(keyToSend(PixKind.email, 'a@b.com')).toBe('a@b.com');
  });

  it('recognises and shows a saved key', () => {
    expect(kindOfStored('+5511912345678')).toBe(PixKind.phone);
    expect(kindOfStored('12345678901')).toBe(PixKind.cpf);
    expect(kindOfStored('12345678000195')).toBe(PixKind.cnpj);
    expect(kindOfStored('a@b.com')).toBe(PixKind.email);
    expect(kindOfStored('')).toBeNull();
    expect(displayKey(PixKind.phone, '+5511912345678')).toBe('(11) 91234-5678');
  });
});
