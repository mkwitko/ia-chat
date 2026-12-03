import { labelOf } from '@/i18n/messages';
import { useState } from 'react';
import { ApiError } from '@/lib/api';
import { usePrefill, type PrefillSuggestion } from './onboarding-api';
import { PrefillCopy as Copy } from './prefill-copy';
import { PrefillReview } from './prefill-review';
import { FindForm } from './find-form';

const errorText = (error: Error) =>
  (error instanceof ApiError && error.code ? labelOf(Copy.errors, error.code) : undefined) ??
  Copy.genericError;

/** Spec 09, "Onde te encontram": the links (each in its own field), then the review of what was found. */
export function FindSection({ onApplied }: Readonly<{ onApplied?: () => void }>) {
  const [found, setFound] = useState<PrefillSuggestion | null>(null);
  const prefill = usePrefill();
  const close = () => {
    setFound(null);
  };
  return (
    <>
      {/* The form stays mounted under the review: what was typed is there on the way back. */}
      <div hidden={found !== null}>
        <FindForm
          pending={prefill.isPending}
          error={prefill.error ? errorText(prefill.error) : null}
          onSearch={(source) => {
            prefill.mutate(source, {
              onSuccess: ({ suggestion }) => {
                setFound(suggestion);
              },
            });
          }}
        />
      </div>
      {found && (
        <PrefillReview
          found={found}
          onClose={close}
          onSaved={() => {
            close();
            onApplied?.();
          }}
        />
      )}
    </>
  );
}
