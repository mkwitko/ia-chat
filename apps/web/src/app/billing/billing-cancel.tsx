import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { confirmThen, questionOf } from '@/components/ui/confirm-dialog';
import { useCancel } from './billing-api';
import { BillingCopy as Copy } from './billing-copy';
import { onBillingError } from './billing-errors';

/** "Cancelar assinatura": asks in the panel's own dialog, like every other destructive action. */
export function CancelSection() {
  const cancel = useCancel();
  return (
    <div className="px-4 md:px-0">
      <Button
        variant="outline"
        pending={cancel.isPending}
        onClick={() => {
          confirmThen(
            { ...questionOf(Copy.cancelConfirm), confirm: Copy.cancelYes, destructive: true },
            () => {
              cancel.mutate(undefined, {
                onSuccess: () => toast.success(Copy.cancelled),
                onError: onBillingError,
              });
            },
          );
        }}
      >
        {Copy.cancel}
      </Button>
    </div>
  );
}
