import { AccountCopy } from '../account-settings/account-copy';
import { CardSkeleton } from '@/components/ui/skeleton';
import { CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Route } from '@/routes';
import { LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { useBilling, type Billing } from './billing-api';
import { BillingCopy as Copy, PLAN_LABEL } from './billing-copy';
import { DocumentForm } from './document-form';
import { Plans } from './billing-plans';
import { CancelSection } from './billing-cancel';
import { HelpButton } from '../support/help-button';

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
        <HelpButton label={Copy.offHelp} />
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
          <a href={billing.invoiceUrl} target="_blank" rel="noopener noreferrer">
            {Copy.payInvoice}
          </a>
        </Button>
      )}
    </section>
  );
}
