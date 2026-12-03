import { Dialog } from 'radix-ui';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { HELP_URL } from '@/lib/config';
import { QrCopy as Copy } from './qr-copy';

const TERMS_PATH = '/termo-conexao-qr';
/** The full term published on the site from docs/legal; empty when the site URL is unknown. */
const TERMS_URL = HELP_URL ? new URL(TERMS_PATH, HELP_URL).toString() : '';
const CHECK_ID = 'qr-terms-accept';

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  onAccept: () => void;
}

/** RF-27 in a modal: the risks in plain words, an explicit check, then the accept. */
export function QrTermsDialog({ open, onOpenChange, pending, onAccept }: Readonly<DialogProps>) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] fade-in" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 max-h-[90vh] overflow-y-auto sheet-in rounded-t-2xl border bg-popover text-popover-foreground p-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-card sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[34rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6">
          <QrTerms
            pending={pending}
            onAccept={onAccept}
            onCancel={() => {
              onOpenChange(false);
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function QrTerms({
  pending,
  onAccept,
  onCancel,
}: Readonly<{ pending: boolean; onAccept: () => void; onCancel: () => void }>) {
  const [accepted, setAccepted] = useState(false);
  return (
    <div className="grid gap-4">
      <Dialog.Title className="text-lg text-balance">{Copy.termsTitle}</Dialog.Title>
      <Dialog.Description className="text-sm text-muted-foreground">
        {Copy.termsIntro}
      </Dialog.Description>
      <div className="rounded-xl bg-danger-soft p-4">
        <Risks />
      </div>
      <label htmlFor={CHECK_ID} className="flex min-h-11 items-center gap-3 text-sm font-medium">
        <input
          id={CHECK_ID}
          type="checkbox"
          className="size-5 shrink-0 accent-primary"
          checked={accepted}
          onChange={(event) => {
            setAccepted(event.target.checked);
          }}
        />
        {Copy.accept}
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" onClick={onCancel}>
          {Copy.cancel}
        </Button>
        <Button disabled={!accepted || pending} onClick={onAccept}>
          {pending ? Copy.connecting : Copy.confirm}
        </Button>
      </div>
    </div>
  );
}

function Risks() {
  return (
    <>
      <ul className="grid list-disc gap-2 pl-5 text-sm">
        {Copy.risks.map((risk) => (
          <li key={risk}>{risk}</li>
        ))}
      </ul>
      {TERMS_URL && (
        <a
          className="justify-self-start text-sm font-semibold underline"
          href={TERMS_URL}
          target="_blank"
          rel="noreferrer"
        >
          {Copy.readFull}
        </a>
      )}
    </>
  );
}
