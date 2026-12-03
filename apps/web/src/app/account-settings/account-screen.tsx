import { Bell, CreditCard, Gauge, Gift, ToggleRight } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { Route } from '@/routes';
import { NightlySummary } from '../agenda/summary-time';
import { useBilling, type Billing } from '../billing/billing-api';
import { StatusCopy } from '../clinic/clinic-copy';
import { summaryOf, TopicStatus, type TopicSummary } from '../clinic/clinic-model';
import { EditorScreen } from '../screens/editor-screen';
import type { SummaryItem } from '../screens/summary-list';
import { HelpArticle } from '../screens/screen-help';
import { SummaryScreen } from '../screens/summary-screen';
import { WeeklyReportToggle } from '../screens/weekly-report-toggle';
import { TeamRole } from '../team/team-copy';
import { FeaturesCopy } from '../features/features-copy';
import { useUsage } from '../usage/usage-api';
import { AccountCopy as Copy } from './account-copy';

const SETUP = 'setup';
const RESTRICTED = 'restricted';
const NEEDS_OWNER: ReadonlySet<Billing['status']> = new Set([SETUP, RESTRICTED]);

const STATIC: readonly SummaryItem[] = [
  {
    label: Copy.notifications,
    to: Route.accountNotifications,
    icon: Bell,
    summary: { value: Copy.notificationsHint },
  },
  {
    label: Copy.referral,
    to: Route.referral,
    icon: Gift,
    summary: { value: Copy.referralHint },
    verb: StatusCopy.open,
  },
];

/** Recursos (H-51) is the owner's, like the plan; the others do not see the line. */
const FEATURES_ITEM: SummaryItem = {
  label: FeaturesCopy.title,
  to: Route.accountFeatures,
  icon: ToggleRight,
  summary: { value: FeaturesCopy.hint },
};

type BillingFacts = Pick<
  Billing,
  'status' | 'setupFeeDue' | 'setupFeeCents' | 'setupFeeInstallments' | 'setupFeeOpen'
> &
  Pick<Billing, 'awaitingActivation' | 'firstMonthOpen'>;

/** In setup: the setup fee when choosing the plan, then the first month on activation. */
function setupValue(billing: BillingFacts): string {
  if (billing.firstMonthOpen) return Copy.billingFirstMonth;
  if (billing.setupFeeOpen) return Copy.billingFeeOpen;
  if (billing.awaitingActivation) return Copy.billingAwaitingActivation;
  if (billing.setupFeeDue)
    return Copy.billingSetupFee(billing.setupFeeCents, billing.setupFeeInstallments);
  return Copy.billingStatus.setup;
}

/** The setup fee, the first month or a late payment is what needs the owner here. */
export function billingSummary(billing: BillingFacts): TopicSummary {
  const { status } = billing;
  const value = status === SETUP ? setupValue(billing) : Copy.billingStatus[status];
  return NEEDS_OWNER.has(status) ? { value, status: TopicStatus.todo } : { value };
}

/** Conta: plan and use, subscription, notices and look, in the settings summary pattern. */
export function AccountScreen() {
  const usage = useUsage();
  const billing = useBilling();
  const owner = authClient.useActiveMember().data?.role === TeamRole.owner;
  const items: SummaryItem[] = [
    {
      label: Copy.usage,
      to: Route.usage,
      icon: Gauge,
      summary: summaryOf(usage, (data) => ({
        value: Copy.usageValue(data.plan, data.conversations, data.franchise),
      })),
      verb: StatusCopy.open,
    },
    {
      label: Copy.billing,
      to: Route.billing,
      icon: CreditCard,
      summary: summaryOf(billing, billingSummary),
      verb: StatusCopy.open,
    },
    ...(owner ? [FEATURES_ITEM] : []),
    ...STATIC,
  ];
  return (
    <SummaryScreen title={Copy.title} intro={Copy.intro} items={items} help={HelpArticle.account} />
  );
}

/** Conta › Avisos: the weekly report switch and the nightly summary (the theme lives in Mais). */
export function NotificationsScreen() {
  return (
    <EditorScreen
      title={Copy.notifications}
      intro={Copy.notificationsIntro}
      back={{ to: Route.account, label: Copy.title }}
    >
      <WeeklyReportToggle />
      <NightlySummary />
    </EditorScreen>
  );
}
