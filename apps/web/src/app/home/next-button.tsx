import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { confirmThen } from '@/components/ui/confirm-dialog';
import { useActivate, useBilling } from '../billing/billing-api';
import { activatedText, activateState } from '../clinic/activate-model';
import { onActivateError } from '../clinic/activate-card';
import { ActivateCopy } from '../clinic/clinic-copy';
import { HomeCopy } from './home-copy';
import { SetupStep } from './home-mode';

const BUTTON = 'w-full max-w-md sm:w-auto';
const Copy = HomeCopy.setup;

interface NextButtonProps {
  next: SetupStep;
  /** Where the step is done; also the fallback when the assistant cannot be turned on yet. */
  to: string;
}

/** The one button of the setup card: the next step, or turning the assistant on right here. */
export function NextButton({ next, to }: Readonly<NextButtonProps>) {
  if (next === SetupStep.activate) return <ActivateNow to={to} />;
  return (
    <Button asChild size="lg" className={BUTTON}>
      <Link to={to}>{Copy.steps[next]}</Link>
    </Button>
  );
}

/** Every step before it is done here, so only the plan and the fee can still stop it. */
function ActivateNow({ to }: Readonly<{ to: string }>) {
  const billing = useBilling();
  const activate = useActivate();
  const { text, canTurnOn } = activateState(true, billing.data);
  if (!canTurnOn)
    return (
      <div className="grid justify-items-center gap-2">
        <p className="max-w-md text-sm text-pretty text-muted-foreground">{text}</p>
        <Button asChild size="lg" className={BUTTON}>
          <Link to={to}>{Copy.steps[SetupStep.activate]}</Link>
        </Button>
      </div>
    );
  return (
    <Button
      size="lg"
      className={BUTTON}
      pending={activate.isPending}
      onClick={() => {
        // It starts the free days or charges the first month: it asks first and says which.
        confirmThen({ title: ActivateCopy.title, body: text, confirm: ActivateCopy.action }, () => {
          activate.mutate(undefined, {
            onSuccess: () => toast.success(activatedText(billing.data)),
            onError: onActivateError,
          });
        });
      }}
    >
      {Copy.steps[SetupStep.activate]}
    </Button>
  );
}
