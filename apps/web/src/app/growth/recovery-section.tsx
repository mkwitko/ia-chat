import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { notifyError } from '@/lib/notify';
import { feedback, notifySaved } from '../setup/feedback';
import { AreaField } from '../setup/fields';
import {
  TIME_OR_PRICE,
  useSaveRecovery,
  type RecoveryItem,
  type RecoveryReason,
  type RecoveryView,
} from './recovery-api';
import { RecoveryCopy as Copy } from './recovery-copy';

// JOR-05 (H-130): one text per situation the client stopped at. The list first; one situation at
// a time opens its text (one task per screen). Saving is approving, like H-44.

const MAX_TEXT = 600;

export function RecoverySection({ view }: Readonly<{ view: RecoveryView }>) {
  const [open, setOpen] = useState<RecoveryReason | null>(null);
  const item = view.reasons.find((one) => one.reason === open);
  return (
    <section
      aria-label={Copy.heading}
      className="grid content-start gap-4 rounded-2xl bg-card p-5 shadow-card md:p-6"
    >
      <h2 className="text-lg">{item ? Copy.reasons[item.reason] : Copy.heading}</h2>
      {item ? (
        <ReasonForm
          key={item.reason}
          item={item}
          onBack={() => {
            setOpen(null);
          }}
        />
      ) : (
        <ReasonList items={view.reasons} onOpen={setOpen} />
      )}
    </section>
  );
}

interface ListProps {
  items: readonly RecoveryItem[];
  onOpen: (reason: RecoveryReason) => void;
}

function ReasonList({ items, onOpen }: Readonly<ListProps>) {
  return (
    <>
      <p className="text-sm text-pretty text-muted-foreground">{Copy.intro}</p>
      <ul className="grid gap-2">
        {items.map((item) => (
          <li key={item.reason}>
            <button
              type="button"
              aria-label={Copy.open(Copy.reasons[item.reason])}
              onClick={() => {
                onOpen(item.reason);
              }}
              className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-muted/50 px-4 py-3 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="font-medium">{Copy.reasons[item.reason]}</span>
                <span className="text-sm text-muted-foreground">
                  {item.text === null ? Copy.off : Copy.on}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function onSaveError(error: Error) {
  if (error instanceof ApiError && error.code === TIME_OR_PRICE) notifyError(Copy.timeOrPrice);
  else feedback.onError(error);
}

function useReasonForm(item: RecoveryItem) {
  const save = useSaveRecovery();
  const [text, setText] = useState(item.text ?? item.defaultText);
  const approved = item.text !== null && item.text === text.trim();
  const send = (value: string | null) => {
    save.mutate(
      { reason: item.reason, text: value },
      { onSuccess: notifySaved, onError: onSaveError },
    );
  };
  return { save, text, setText, approved, send };
}

function ReasonForm({ item, onBack }: Readonly<{ item: RecoveryItem; onBack: () => void }>) {
  const { save, text, setText, approved, send } = useReasonForm(item);
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        send(text.trim());
      }}
    >
      <AreaField
        id={`recovery-${item.reason}`}
        label={Copy.textLabel}
        hint={Copy.textHint}
        value={text}
        onChange={setText}
        maxLength={MAX_TEXT}
      />
      <p className="text-sm font-medium" role="status">
        {approved ? Copy.approved : Copy.notApproved}
      </p>
      <Actions
        item={item}
        text={text}
        approved={approved}
        pending={save.isPending}
        onDefault={() => {
          setText(item.defaultText);
        }}
        onStop={() => {
          send(null);
        }}
      />
      <Button type="button" variant="link" className="justify-self-start px-0" onClick={onBack}>
        {Copy.back}
      </Button>
    </form>
  );
}

interface ActionsProps {
  item: RecoveryItem;
  text: string;
  approved: boolean;
  pending: boolean;
  onDefault: () => void;
  onStop: () => void;
}

function Actions({ item, text, approved, pending, onDefault, onStop }: Readonly<ActionsProps>) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="submit" pending={pending} disabled={!text.trim() || approved}>
        {Copy.save}
      </Button>
      {text.trim() !== item.defaultText && (
        <Button type="button" variant="ghost" onClick={onDefault}>
          {Copy.useDefault}
        </Button>
      )}
      {item.text !== null && (
        <Button type="button" variant="ghost" onClick={onStop}>
          {Copy.stop}
        </Button>
      )}
    </div>
  );
}
