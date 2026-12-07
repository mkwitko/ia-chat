import { AnimatePresence } from 'motion/react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { confirmThen } from '@/components/ui/confirm-dialog';
import { dateFormat } from '@/i18n/locale';
import { ApiError } from '@/lib/api';
import { formatCents } from '@/lib/money';
import { notifyError } from '@/lib/notify';
import { Route } from '@/routes';
import { PendingCharges } from '../charges/pending-charges';
import { ListSkeleton, LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { EmptyArt } from '../screens/empty-art';
import { EmptyState } from '../screens/empty-state';
import { RiseItem } from '../screens/rise';
import { CommonCopy } from '../setup/setup-copy';
import { useConfirmDeposit, usePendingDeposits, type PendingDeposit } from './deposits-api';
import { DepositsCopy as Copy } from './deposits-copy';

const CONFLICT = 409;
const WHEN = dateFormat({
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});
const TIME = dateFormat({ hour: '2-digit', minute: '2-digit' });

/** H-52: where the deposit notice opens. "Recebi o Pix" asks first: it releases the confirmation to the client. */
export function DepositsScreen() {
  const deposits = usePendingDeposits();
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.home, label: Copy.backHome }}
    >
      {deposits.isPending && <ListSkeleton />}
      {deposits.isError && (
        <LoadError message={Copy.loadFailed} onRetry={() => void deposits.refetch()} />
      )}
      {deposits.data?.length === 0 && (
        <EmptyState
          art={EmptyArt.agenda}
          title={Copy.emptyTitle}
          body={Copy.empty}
          action={
            <Button asChild variant="outline">
              <Link to={Route.depositSettings}>{Copy.settingsLink}</Link>
            </Button>
          }
        />
      )}
      {deposits.data && deposits.data.length > 0 && (
        <ul className="grid gap-4">
          <AnimatePresence initial={false}>
            {deposits.data.map((deposit, index) => (
              <RiseItem key={deposit.id} index={index}>
                <DepositCard deposit={deposit} />
              </RiseItem>
            ))}
          </AnimatePresence>
        </ul>
      )}
      <PendingCharges />
    </EditorScreen>
  );
}

/** "Recebi o Pix": asks first, since confirming releases the message to the client. */
function useAskThenConfirm(deposit: PendingDeposit) {
  const confirm = useConfirmDeposit();
  const ask = () => {
    const title = Copy.confirmTitle(
      formatCents(deposit.amountCents),
      deposit.contactName ?? Copy.unnamed,
    );
    confirmThen({ title, body: Copy.confirmBody, confirm: Copy.confirm }, () => {
      confirm.mutate(deposit.id, {
        onSuccess: () => toast.success(Copy.confirmed),
        onError: (error) => {
          const late = error instanceof ApiError && error.status === CONFLICT;
          notifyError(late ? Copy.expired : CommonCopy.saveFailed);
        },
      });
    });
  };
  return { ask, pending: confirm.isPending };
}

function DepositCard({ deposit }: Readonly<{ deposit: PendingDeposit }>) {
  const { ask, pending } = useAskThenConfirm(deposit);
  return (
    <div className="grid h-full content-start gap-2 rounded-2xl bg-card p-5 shadow-card">
      <p className="font-medium">{deposit.contactName ?? Copy.unnamed}</p>
      <p className="text-sm">
        {Copy.line(deposit.serviceName, WHEN.format(new Date(deposit.startsAt)))}
      </p>
      <p className="text-lg font-semibold">{formatCents(deposit.amountCents)}</p>
      {deposit.receipt && (
        <p className="rounded-md bg-muted p-2 text-sm">
          {Copy.receipt(formatCents(deposit.amountCents))}
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        {Copy.until(TIME.format(new Date(deposit.expiresAt)))}
      </p>
      <Button className="justify-self-start" pending={pending} onClick={ask}>
        {Copy.confirm}
      </Button>
    </div>
  );
}
