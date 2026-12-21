import { describe, expect, it } from 'vitest';
import { accountInput, defaultDueDate, type AccountDraft } from './receivables-model';

const draft: AccountDraft = {
  name: 'Ana Souza',
  email: 'ana@exemplo.com',
  document: '529.982.247-25',
  birthDate: '1990-01-31',
  companyType: '',
  income: 'R$ 5.000',
  phone: '(11) 91234-5678',
  cep: '01001-000',
  street: 'Rua A',
  number: '10',
  province: 'Centro',
};

describe('accountInput', () => {
  it('sends digits and cents, with the birth date for a CPF', () => {
    expect(accountInput(draft)).toMatchObject({
      document: '52998224725',
      birthDate: '1990-01-31',
      incomeCents: 500_000,
      mobilePhone: '11912345678',
      postalCode: '01001000',
    });
  });

  it('asks for a company type when the document is a CNPJ', () => {
    const company = { ...draft, document: '11.222.333/0001-81', birthDate: '' };
    expect(accountInput(company)).toBeNull();
    expect(accountInput({ ...company, companyType: 'MEI' })).toMatchObject({ companyType: 'MEI' });
  });

  it('stays null while a required field is empty', () => {
    expect(accountInput({ ...draft, number: ' ' })).toBeNull();
    expect(accountInput({ ...draft, income: '' })).toBeNull();
  });
});

describe('defaultDueDate', () => {
  it('is three days after today', () => {
    expect(defaultDueDate(new Date('2027-01-30T12:00:00Z'))).toBe('2027-02-02');
  });
});
