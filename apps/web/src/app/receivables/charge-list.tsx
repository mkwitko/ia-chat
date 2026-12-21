import { Button } from '@/components/ui/button';
import { ListSkeleton } from '../inbox/query-states';
import { feedback } from '../setup/feedback';
import { toast } from 'sonner';
import { ChargeStatus, useCancelCharge, useCharges, type ChargeItem } from './receivables-api';
import { ReceivablesCopy as Copy } from './receivables-copy';
import { copyChargeMessage } from './charge-message';
import { dayLabel } from './receivables-model';

/** Latest charges of the consultório (or of one client): pending, paid, overdue or cancelled. */
export function ChargeList({ contactId }: Readonly<{ contactId?: string }>) {
  const charges = useCharges(contactId);
  if (charges.isPending) return <ListSkeleton />;
  const items = charges.data?.charges ?? [];
  return (
    <section className="grid gap-3">
      <h2 className="text-lg">{Copy.chargesTitle}</h2>
      {items.length === 0 && <p className="text-muted-foreground">{Copy.noCharges}</p>}
      <ul className="grid gap-3">
        {items.map((item) => (
          <ChargeRow key={item.id} item={item} />
        ))}
      </ul>
    </section>
  );
}

function ChargeRow({ item }: Readonly<{ item: ChargeItem }>) {
  const cancel = useCancelCharge();
  const open = item.status === ChargeStatus.pending || item.status === ChargeStatus.overdue;
  return (
    <li className="grid gap-2 rounded-xl bg-muted/50 p-4">
      <p className="font-semibold">{item.contactName ?? item.description}</p>
      <p className="text-muted-foreground">
        {Copy.chargeLine(item.amountCents, dayLabel(item.dueDate))} ·{' '}
        {Copy.chargeStatus[item.status]}
      </p>
      {open && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void copyChargeMessage(item)}>
            {Copy.copy}
          </Button>
          <Button
            variant="ghost"
            pending={cancel.isPending}
            onClick={() => {
              cancel.mutate(item.id, {
                onSuccess: () => toast.success(Copy.cancelled),
                onError: feedback.onError,
              });
            }}
          >
            {Copy.cancelCharge}
          </Button>
        </div>
      )}
    </li>
  );
}
