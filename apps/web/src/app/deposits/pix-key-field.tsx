import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { DepositsCopy as Copy } from './deposits-copy';
import { useState } from 'react';
import { PIX_KINDS, displayKey, keyToSend, kindOfStored, maskKey, type PixKind } from './pix-key';

interface PixKeyFieldProps {
  kind: PixKind | null;
  value: string;
  onKind: (kind: PixKind) => void;
  onValue: (value: string) => void;
}

/** The picked kind and the key as typed; `keyToSend` is null until a kind is picked and a key typed. */
export function usePixKey(stored: string) {
  const [kind, setKind] = useState(kindOfStored(stored));
  const [value, setValue] = useState(kind ? displayKey(kind, stored) : '');
  return {
    kind,
    value,
    onKind: (next: PixKind) => {
      setKind(next);
      setValue('');
    },
    onValue: setValue,
    keyToSend: () => (kind && value ? keyToSend(kind, value) : null),
  };
}

const MODE: Record<PixKind, 'numeric' | 'tel' | 'email' | 'text'> = {
  cpf: 'numeric',
  cnpj: 'numeric',
  phone: 'tel',
  email: 'email',
  random: 'text',
};

/** One task at a time: first which kind of key, then the field with that kind's mask. */
export function PixKeyField({ kind, value, onKind, onValue }: Readonly<PixKeyFieldProps>) {
  return (
    <div className="grid gap-3">
      <KindPicker kind={kind} onKind={onKind} />
      {kind && (
        <div className="grid gap-2">
          <Label htmlFor="pix-key">{Copy.pixKey}</Label>
          <Input
            id="pix-key"
            inputMode={MODE[kind]}
            placeholder={Copy.pixKeyPlaceholder[kind]}
            value={value}
            onChange={(event) => {
              onValue(maskKey(kind, event.target.value));
            }}
            required
          />
        </div>
      )}
    </div>
  );
}

function KindPicker({ kind, onKind }: Readonly<Pick<PixKeyFieldProps, 'kind' | 'onKind'>>) {
  return (
    <fieldset className="grid gap-2">
      <legend className="text-base font-medium">{Copy.pixKind}</legend>
      <div className="flex flex-wrap gap-2">
        {PIX_KINDS.map((option) => (
          <label
            key={option}
            className={cn(
              'flex min-h-11 cursor-pointer items-center rounded-lg border border-input bg-card px-4 text-base has-focus-visible:ring-3 has-focus-visible:ring-ring',
              option === kind && 'border-ring bg-muted font-semibold',
            )}
          >
            <input
              type="radio"
              name="pix-kind"
              className="sr-only"
              checked={option === kind}
              onChange={() => {
                onKind(option);
              }}
            />
            {Copy.pixKinds[option]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
