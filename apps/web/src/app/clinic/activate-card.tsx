import { Power } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { notifyError } from '@/lib/notify';
import { useActivate, useBilling } from '../billing/billing-api';
import { useOnboarding } from '../onboarding/onboarding-api';
import { notifySaveError } from '../setup/feedback';
import { activatedText, activateErrorMessage, activateState } from './activate-model';
import { ActivateCopy as Copy } from './clinic-copy';

export function onActivateError(error: Error) {
  const message = activateErrorMessage(error);
  if (message) notifyError(message);
  else notifySaveError(error);
}

/**
 * The guided tour went away (owner, 03/12/2026: our team sets up each client): the assistant is
 * turned on here, once every row is done and the setup fee is paid. Turning it on charges the
 * first month; it answers once that payment is confirmed. Gone once it is on.
 */
export function ActivateCard({ ready }: Readonly<{ ready: boolean }>) {
  const onboarding = useOnboarding();
  const billing = useBilling();
  const activate = useActivate();
  if (onboarding.data?.current == null) return null;
  const { text, canTurnOn } = activateState(ready, billing.data);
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
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
      <Button
        disabled={!canTurnOn}
        pending={activate.isPending}
        onClick={() => {
          activate.mutate(undefined, {
            onSuccess: () => toast.success(activatedText(billing.data)),
            onError: onActivateError,
          });
        }}
      >
        {Copy.action}
      </Button>
    </section>
  );
}
