import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Collapse } from '@/components/ui/collapse';
import { StatSkeleton } from '@/components/ui/skeleton';
import { Route } from '@/routes';
import { AccountCopy } from '../account-settings/account-copy';
import { LoadError } from '../inbox/query-states';
import { OperatorAccessNotice } from '../operator/operator-notices';
import { EditorScreen } from '../screens/editor-screen';
import { CapForm } from './cap-form';
import { MetaBlock } from './meta-block';
import { useUsage, type Usage } from './usage-api';
import { UsageBar } from './usage-bar';
import { monthLabel, UsageCopy as Copy } from './usage-copy';

const CARD = 'grid content-start gap-4 rounded-2xl bg-card p-5 shadow-card md:p-6';

/**
 * Spec 10, "Plano e uso" (owner, 02/12/2026: "tem que melhorar"): the plan and the month's use in
 * one card (the bar shows even at zero), the extra conversations with the cap beside it, then Meta.
 */
export function UsageScreen() {
  const usage = useUsage();
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.account, label: AccountCopy.title }}
      bare
    >
      {usage.isPending && <StatSkeleton />}
      {usage.isError && (
        <LoadError message={Copy.loadFailed} onRetry={() => void usage.refetch()} />
      )}
      {usage.data && <UsageContent usage={usage.data} />}
    </EditorScreen>
  );
}

function UsageContent({ usage }: Readonly<{ usage: Usage }>) {
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <PlanCard usage={usage} />
      <ExtraCard usage={usage} />
      <div className={`${CARD} lg:col-span-3`}>
        <MetaBlock />
      </div>
      <OperatorAccessNotice />
    </div>
  );
}

function alertOf({ restricted, full, warning }: Usage): string | null {
  if (restricted) return Copy.restricted;
  if (full) return Copy.full;
  return warning ? Copy.warning : null;
}

function PlanCard({ usage }: Readonly<{ usage: Usage }>) {
  const alert = alertOf(usage);
  const left = Math.max(usage.franchise - usage.conversations, 0);
  return (
    <section className={`${CARD} lg:col-span-2`} aria-label={Copy.planName(usage.plan)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h2 className="text-xl">{Copy.planName(usage.plan)}</h2>
          <p className="text-sm text-muted-foreground">
            {Copy.perMonth(usage.monthlyCents)} · {monthLabel(usage.month)}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to={Route.billing}>{Copy.changePlan}</Link>
        </Button>
      </div>
      <UsageBar usage={usage} />
      <p className="text-sm font-medium tabular-nums">{Copy.left(left)}</p>
      {alert && (
        <p role="status" className="rounded-lg bg-attention-soft p-3 text-sm">
          {alert}
        </p>
      )}
      <p className="text-sm text-muted-foreground">{Copy.conversationHelp}</p>
    </section>
  );
}

function ExtraCard({ usage }: Readonly<{ usage: Usage }>) {
  return (
    <section className={CARD} aria-label={Copy.overageHeading}>
      <h2 className="text-lg">{Copy.overageHeading}</h2>
      <p className="text-3xl font-semibold tabular-nums">{usage.overageConversations}</p>
      <p className="text-sm text-muted-foreground tabular-nums">
        {usage.overageConversations > 0
          ? Copy.overageLine(usage.overageConversations, usage.overageCents)
          : Copy.overageNone}
      </p>
      <div className="grid gap-2 border-t pt-4">
        <p className="text-sm font-semibold">{Copy.capHeading}</p>
        <p className="text-sm tabular-nums">
          {usage.capCents === null ? Copy.capNone : Copy.capOf(usage.capCents)}
        </p>
        <Collapse summary={Copy.capEdit} summaryClassName="min-h-10 text-sm font-medium">
          <div className="pt-2">
            <CapForm usage={usage} />
          </div>
        </Collapse>
      </div>
    </section>
  );
}
