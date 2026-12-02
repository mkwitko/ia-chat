import { useState } from 'react';
import { CEP_LENGTH, cepDigits, formatCepAddress, lookupCep, maskCep } from '@/lib/cep';
import { TextField } from '../setup/fields';
import { ProfileCopy as Copy } from './profile-copy';

const CepState = { idle: 'idle', loading: 'loading', notFound: 'notFound' } as const;
type CepState = (typeof CepState)[keyof typeof CepState];

const HINTS: Record<CepState, string> = {
  idle: Copy.cepHint,
  loading: Copy.cepLoading,
  notFound: Copy.cepNotFound,
};

/** Fills the address from ViaCEP once the CEP is complete; the CEP itself lives in the address text. */
export function CepField({ onFound }: Readonly<{ onFound: (address: string) => void }>) {
  const [cep, setCep] = useState('');
  const [state, setState] = useState<CepState>(CepState.idle);

  const change = (value: string) => {
    const digits = cepDigits(value);
    setCep(maskCep(digits));
    setState(CepState.idle);
    if (digits.length !== CEP_LENGTH) return;
    setState(CepState.loading);
    void lookupCep(digits).then((found) => {
      if (!found) {
        setState(CepState.notFound);
        return;
      }
      setState(CepState.idle);
      onFound(formatCepAddress(found, digits));
    });
  };

  return (
    <TextField
      id="place-cep"
      label={Copy.cep}
      hint={HINTS[state]}
      value={cep}
      onChange={change}
      inputMode="numeric"
      autoComplete="postal-code"
      placeholder="00000-000"
      className="max-w-40"
    />
  );
}

interface AddressProps {
  address: string;
  onChange: (address: string) => void;
}

/** CEP first (fills the rest), then the full address the owner completes with the number. */
export function AddressFields({ address, onChange }: Readonly<AddressProps>) {
  return (
    <>
      <CepField onFound={onChange} />
      <TextField
        id="place-address"
        label={Copy.address}
        hint={Copy.addressHint}
        value={address}
        onChange={onChange}
        required
        maxLength={300}
      />
    </>
  );
}
