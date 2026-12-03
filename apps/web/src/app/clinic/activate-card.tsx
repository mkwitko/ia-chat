import { Power } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { notifyError } from '@/lib/notify';
import { Status, Step, StepBlock, useOnboarding, useSaveStep } from '../onboarding/onboarding-api';
import { notifySaveError } from '../setup/feedback';
import { ActivateCopy as Copy } from './clinic-copy';

function onActivateError(error: Error) {
  if (error instanceof ApiError && error.code === StepBlock.whatsappNotConnected)
    notifyError(Copy.needsWhatsapp);
  else notifySaveError(error);
}

/**
 * The guided tour went away (owner, 03/12/2026: our team sets up each client): the assistant is
 * turned on here, once every row is done. Gone once it is on.
 */
export function ActivateCard({ ready }: Readonly<{ ready: boolean }>) {
  const onboarding = useOnboarding();
  const save = useSaveStep();
  if (onboarding.data?.current == null) return null;
  return (
    <section
      aria-label={Copy.title}
      className="mx-4 flex flex-wrap items-center gap-4 rounded-2xl bg-card p-5 shadow-card md:mx-0 md:p-6"
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
        <Power className="size-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <div className="grid min-w-0 flex-1 gap-1">
        <h2 className="text-lg">{Copy.title}</h2>
        <p className="text-sm text-muted-foreground">{ready ? Copy.ready : Copy.notReady}</p>
      </div>
      <Button
        disabled={!ready}
        pending={save.isPending}
        onClick={() => {
          save.mutate(
            { step: Step.activation, status: Status.done },
            { onSuccess: () => toast.success(Copy.done), onError: onActivateError },
          );
        }}
      >
        {Copy.action}
      </Button>
    </section>
  );
}
