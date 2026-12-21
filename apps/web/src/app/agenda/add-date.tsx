import { toast } from 'sonner';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { AddButton } from '../setup/add-button';
import { feedback } from '../setup/feedback';
import { AvailabilityCopy as Week } from './agenda-copy';
import { useCreateTimeOff } from './agenda-api';
import { AddDate, AddHours } from './exceptions-fields';
import { ExceptionsCopy as Copy } from './exceptions-copy';
import { useSaveExceptions } from './exceptions-api';
import { withDateHours, withDateOnRequest, type Exceptions } from './exceptions-model';
import { TimeOffForm } from './time-off-form';

const Kind = { off: 'off', hours: 'hours', onRequest: 'onRequest' } as const;
type Kind = (typeof Kind)[keyof typeof Kind];

const KINDS = [
  { kind: Kind.off, label: Copy.kindOff, hint: Copy.kindOffHint },
  { kind: Kind.hours, label: Copy.kindHours, hint: Copy.kindHoursHint },
  { kind: Kind.onRequest, label: Copy.kindOnRequest, hint: Copy.kindOnRequestHint },
];

interface Props {
  exceptions: Exceptions;
  professionalId: string | undefined;
}

/** "Adicionar data": first what kind of date, then only that form. */
export function AddDateFlow({ exceptions, professionalId }: Readonly<Props>) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind | null>(null);
  const close = () => {
    setOpen(false);
    setKind(null);
  };
  if (!open)
    return (
      <AddButton
        label={Copy.add}
        onClick={() => {
          setOpen(true);
        }}
      />
    );
  return (
    <section className="grid gap-3 rounded-xl bg-card p-4 shadow-card">
      {kind === null ? (
        <KindChoice onChoose={setKind} onCancel={close} />
      ) : (
        <KindForm
          kind={kind}
          exceptions={exceptions}
          professionalId={professionalId}
          onDone={close}
        />
      )}
    </section>
  );
}

function KindChoice({
  onChoose,
  onCancel,
}: Readonly<{ onChoose: (kind: Kind) => void; onCancel: () => void }>) {
  return (
    <>
      <h2 className="font-semibold">{Copy.whatKind}</h2>
      <div className="grid gap-2">
        {KINDS.map((one) => (
          <button
            key={one.kind}
            type="button"
            onClick={() => {
              onChoose(one.kind);
            }}
            className="grid min-h-11 gap-0.5 rounded-xl border border-input p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span className="font-semibold">{one.label}</span>
            <span className="text-sm text-muted-foreground">{one.hint}</span>
          </button>
        ))}
      </div>
      <CancelButton onClick={onCancel} />
    </>
  );
}

function CancelButton({ onClick }: Readonly<{ onClick: () => void }>) {
  return (
    <Button type="button" variant="ghost" className="justify-self-start" onClick={onClick}>
      {Copy.cancel}
    </Button>
  );
}

function OffForm({
  professionalId,
  onDone,
}: Readonly<{ professionalId: string | undefined; onDone: () => void }>) {
  const create = useCreateTimeOff(professionalId);
  return (
    <TimeOffForm
      pending={create.isPending}
      onCancel={onDone}
      onSubmit={(body) => {
        create.mutate(body, {
          onError: feedback.onError,
          onSuccess: (result) => {
            feedback.onSuccess();
            onDone();
            const count = (result as { conflicts?: number } | undefined)?.conflicts ?? 0;
            if (count > 0) toast.warning(Week.conflicts(count));
          },
        });
      }}
    />
  );
}

function KindForm({
  kind,
  exceptions,
  professionalId,
  onDone,
}: Readonly<Props & { kind: Kind; onDone: () => void }>) {
  const save = useSaveExceptions(professionalId);
  const saveSet = (set: Exceptions) => {
    save.mutate(set, {
      onSuccess: () => {
        feedback.onSuccess();
        onDone();
      },
      onError: feedback.onError,
    });
  };
  return (
    <>
      {kind === Kind.off && <OffForm professionalId={professionalId} onDone={onDone} />}
      {kind === Kind.hours && (
        <AddHours
          onAdd={(hours) => {
            saveSet(withDateHours(exceptions, hours));
          }}
        />
      )}
      {kind === Kind.onRequest && (
        <AddDate
          onAdd={(date) => {
            saveSet(withDateOnRequest(exceptions, date));
          }}
        />
      )}
      {kind !== Kind.off && <CancelButton onClick={onDone} />}
    </>
  );
}
