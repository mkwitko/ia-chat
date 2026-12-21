import { maskCep } from '@/lib/cep';
import { maskDocument } from '@/lib/document-mask';
import { maskReais } from '@/lib/money';
import { maskPhone } from '@/lib/phone';
import { SelectField } from '../customers/select-field';
import { MaskedField, TextField } from '../setup/fields';
import { ReceivablesCopy as Copy } from './receivables-copy';
import type { AccountDraft } from './receivables-model';

const CPF_LENGTH = 11;
const EMPTY = '';

export interface FieldsProps {
  draft: AccountDraft;
  set: (patch: Partial<AccountDraft>) => void;
}

const binder =
  ({ draft, set }: FieldsProps) =>
  (key: keyof AccountDraft) => ({
    value: draft[key],
    onChange: (value: string) => {
      set({ [key]: value });
    },
  });

/** Who the account belongs to: name, e-mail, CPF or CNPJ and what Asaas asks of each. */
export function PersonFields(props: Readonly<FieldsProps>) {
  const bind = binder(props);
  const digits = props.draft.document.replaceAll(/\D/g, EMPTY);
  return (
    <>
      <TextField id="acc-name" label={Copy.name} {...bind('name')} />
      <TextField id="acc-email" label={Copy.email} type="email" {...bind('email')} />
      <MaskedField
        id="acc-doc"
        label={Copy.document}
        inputMode="numeric"
        mask={maskDocument}
        {...bind('document')}
      />
      {digits.length === CPF_LENGTH && (
        <TextField id="acc-birth" label={Copy.birthDate} type="date" {...bind('birthDate')} />
      )}
      {digits.length > CPF_LENGTH && (
        <SelectField id="acc-type" label={Copy.companyType} {...bind('companyType')}>
          <option value={EMPTY}>-</option>
          {Object.entries(Copy.companyTypes).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
      )}
    </>
  );
}

export function ContactFields(props: Readonly<FieldsProps>) {
  const bind = binder(props);
  return (
    <>
      <MaskedField
        id="acc-income"
        label={Copy.income}
        inputMode="numeric"
        mask={maskReais}
        {...bind('income')}
      />
      <MaskedField
        id="acc-phone"
        label={Copy.phone}
        inputMode="tel"
        mask={maskPhone}
        {...bind('phone')}
      />
    </>
  );
}

export function AddressFields(props: Readonly<FieldsProps>) {
  const bind = binder(props);
  return (
    <>
      <MaskedField
        id="acc-cep"
        label={Copy.cep}
        inputMode="numeric"
        mask={maskCep}
        {...bind('cep')}
      />
      <TextField id="acc-street" label={Copy.street} {...bind('street')} />
      <TextField id="acc-number" label={Copy.number} {...bind('number')} />
      <TextField id="acc-province" label={Copy.province} {...bind('province')} />
    </>
  );
}
