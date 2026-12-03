import { useState } from 'react';
import { toast } from 'sonner';
import { notifyError } from '@/lib/notify';
import { ApiError } from '@/lib/api';
import { centsToInput, maskReais, parseReais } from '@/lib/money';
import { FormActions, MaskedField } from '../setup/fields';
import { useSaveCap, type Usage } from './usage-api';
import { UsageCopy as Copy } from './usage-copy';

const FORBIDDEN = 403;
const NO_CAP = '';

function onSaveError(error: Error) {
  const forbidden = error instanceof ApiError && error.status === FORBIDDEN;
  notifyError(forbidden ? Copy.capForbidden : Copy.capSaveFailed);
}

/** Owner's overage cap, typed in reais and stored in cents; blank means no cap. */
export function CapForm({ usage }: Readonly<{ usage: Usage }>) {
  const [text, setText] = useState(usage.capCents === null ? NO_CAP : centsToInput(usage.capCents));
  const save = useSaveCap();
  const typed = text.trim() === NO_CAP ? null : parseReais(text);
  const invalid = text.trim() !== NO_CAP && typed === null;
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (invalid) return;
        save.mutate(typed, { onSuccess: () => toast.success(Copy.capSaved), onError: onSaveError });
      }}
    >
      <MaskedField
        id="usage-cap"
        mask={maskReais}
        label={Copy.capLabel}
        value={text}
        onChange={setText}
        inputMode="decimal"
        placeholder={Copy.capPlaceholder}
        hint={Copy.capHint}
        aria-invalid={invalid}
      />
      {invalid && (
        <p role="alert" className="text-sm text-destructive">
          {Copy.capInvalid}
        </p>
      )}
      <FormActions pending={save.isPending} disabled={invalid} />
    </form>
  );
}
