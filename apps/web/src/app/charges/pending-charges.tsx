import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { formatCents } from '@/lib/money';
import { notifyError } from '@/lib/notify';
import {
  ChargeAction,
  ChargeKind,
  useChargeAction,
  useChargesOn,
  usePendingCharges,
  type PendingCharge,
} from './charges-api';
import { ChargesCopy as Copy } from './charges-copy';

// H-107: charges waiting for "Recebi", under the deposits on /sinais. Confirming has an undo
// (a mistaken tap); nothing is confirmed by itself.

const CONFLICT = 409;

/** Null while the feature is off or nothing waits. */
export function PendingCharges() {
  const on = useChargesOn();
  const charges = usePendingCharges(on);
  if (!on || !charges.data || charges.data.length === 0) return null;
  return (
    <section className="grid gap-3">
      <h2 className="text-lg">{Copy.pendingTitle}</h2>
      <p className="text-muted-foreground">{Copy.pendingIntro}</p>
      <ul className="grid gap-4 md:grid-cols-2">
        {charges.data.map((charge) => (
          <li key={charge.id}>
            <ChargeCard charge={charge} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function useCardActions(charge: PendingCharge) {
  const act = useChargeAction();
  const run = (action: ChargeAction, done: () => void) => {
    act.mutate(
      { id: charge.id, action },
      {
        onSuccess: done,
        onError: (error) => {
          const inUse = error instanceof ApiError && error.status === CONFLICT;
          notifyError(inUse ? Copy.inUse : Copy.failedAction);
        },
      },
    );
  };
  const received = () => {
    run(ChargeAction.confirm, () => {
      const isPackage = charge.kind === ChargeKind.package;
      toast.success(isPackage ? Copy.receivedPackage : Copy.receivedToast, {
        action: {
          label: Copy.undo,
          onClick: () => {
            run(ChargeAction.undo, () => toast(Copy.undone));
          },
        },
      });
    });
  };
  const cancel = () => {
    run(ChargeAction.cancel, () => toast(Copy.cancelled));
  };
  return { pending: act.isPending, received, cancel };
}

function ChargeCard({ charge }: Readonly<{ charge: PendingCharge }>) {
  const { pending, received, cancel } = useCardActions(charge);
  return (
    <div className="grid h-full content-start gap-2 rounded-2xl bg-card p-5 shadow-card">
      <p className="font-medium">{charge.contactName}</p>
      <p className="text-sm">{charge.description}</p>
      <p className="text-lg font-semibold">{formatCents(charge.amountCents)}</p>
      <div className="flex flex-wrap gap-2">
        <Button pending={pending} onClick={received}>
          {Copy.received}
        </Button>
        <Button variant="ghost" onClick={cancel}>
          {Copy.cancel}
        </Button>
      </div>
    </div>
  );
}
