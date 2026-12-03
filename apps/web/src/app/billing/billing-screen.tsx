import { AccountCopy } from '../account-settings/account-copy';
import { CardSkeleton } from '@/components/ui/skeleton';
import { CreditCard } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Route } from '@/routes';
import { LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { useBilling, useCancel, type Billing } from './billing-api';
import { BillingCopy as Copy, PLAN_LABEL } from './billing-copy';
import { DocumentForm } from './document-form';
import { Plans } from './billing-plans';
import { onBillingError } from './billing-errors';

const FADE = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } };
const CARD = 'grid gap-3 rounded-2xl bg-card p-5 shadow-card md:p-6';

/** Spec 05, "Assinatura do SaaS": the plan, the open invoice, subscribe, change, cancel. */
export function BillingScreen() {
  const billing = useBilling();
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.account, label: AccountCopy.title }}
      bare
    >
      {billing.isPending && <CardSkeleton />}
      {billing.isError && (
        <LoadError message={Copy.loadFailed} onRetry={() => void billing.refetch()} />
      )}
      {billing.data && <BillingContent billing={billing.data} />}
    </EditorScreen>
  );
}

function BillingContent({ billing }: Readonly<{ billing: Billing }>) {
  if (!billing.enabled)
    return (
      <div className={`${CARD} justify-items-center py-10 text-center`}>
        <span className="flex size-12 items-center justify-center rounded-2xl bg-jade-soft text-jade-ink">
          <CreditCard className="size-6" aria-hidden="true" />
        </span>
        <p className="max-w-sm text-sm">{Copy.off}</p>
      </div>
    );
  if (billing.complimentary)
    return (
      <div className={`${CARD} justify-items-center py-10 text-center`} role="status">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-jade-soft text-jade-ink">
          <CreditCard className="size-6" aria-hidden="true" />
        </span>
        <p className="text-lg font-semibold">
          {Copy.complimentary(PLAN_LABEL[billing.plan] ?? billing.plan)}
        </p>
        <p className="max-w-sm text-sm text-muted-foreground">{Copy.complimentaryHint}</p>
      </div>
    );
  return (
    <div className="grid gap-6">
      <StatusCard billing={billing} />
      {!billing.documentSet && !billing.subscribed && (
        <div className={CARD}>
          <DocumentForm />
        </div>
      )}
      {billing.documentSet && <Plans billing={billing} />}
      {(billing.subscribed || billing.setupFeeOpen) && <CancelSection />}
    </div>
  );
}

/** Only when there is something to do or know (owner, 02/12/2026: the plain status looked bad). */
function StatusCard({ billing }: Readonly<{ billing: Billing }>) {
  if (!billing.endsAt && !billing.overdueSince && !billing.invoiceUrl) return null;
  return (
    <section className={CARD} role="status">
      {billing.endsAt && <p className="text-sm">{Copy.endsAt(billing.endsAt)}</p>}
      {billing.overdueSince && <p className="text-sm text-danger">{Copy.overdue}</p>}
      {billing.invoiceUrl && (
        <Button asChild className="justify-self-start">
          <a href={billing.invoiceUrl} rel="noreferrer">
            {Copy.payInvoice}
          </a>
        </Button>
      )}
    </section>
  );
}

function CancelSection() {
  const [asking, setAsking] = useState(false);
  return (
    <AnimatePresence mode="wait" initial={false}>
      {asking ? (
        <CancelConfirm
          key="confirm"
          onBack={() => {
            setAsking(false);
          }}
        />
      ) : (
        <m.div key="ask" className="px-4 md:px-0" {...FADE}>
          <Button
            variant="outline"
            onClick={() => {
              setAsking(true);
            }}
          >
            {Copy.cancel}
          </Button>
        </m.div>
      )}
    </AnimatePresence>
  );
}

function CancelConfirm({ onBack }: Readonly<{ onBack: () => void }>) {
  const cancel = useCancel();
  return (
    <m.div
      className="grid gap-3 px-4 md:px-0"
      role="alertdialog"
      aria-label={Copy.cancel}
      {...FADE}
    >
      <p className="text-sm">{Copy.cancelConfirm}</p>
      <div className="flex gap-2">
        <Button
          variant="destructive"
          pending={cancel.isPending}
          onClick={() => {
            cancel.mutate(undefined, {
              onSuccess: () => toast.success(Copy.cancelled),
              onError: onBillingError,
            });
          }}
        >
          {Copy.cancelYes}
        </Button>
        <Button variant="outline" onClick={onBack}>
          {Copy.cancelNo}
        </Button>
      </div>
    </m.div>
  );
}
