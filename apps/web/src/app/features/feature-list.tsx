import * as m from 'motion/react-m';
import { Link } from 'react-router';
import { Route } from '@/routes';
import { DepositsCopy } from '../deposits/deposits-copy';
import { ReactivationCopy } from '../reactivation/reactivation-copy';
import { PLAN_LABEL } from '../billing/billing-copy';
import { SwitchRow } from '../growth/switch-row';
import { ListSkeleton, LoadError } from '../inbox/query-states';
import { feedback } from '../setup/feedback';
import { FeatureKey, useFeatures, useSaveFeature, type FeatureState } from './features-api';
import { FeaturesCopy as Copy } from './features-copy';
import { FEATURE_ICON } from './feature-icons';

/**
 * The catalog in two groups (owner, 02/12/2026): what the plan has, each with its switch, then what
 * other plans have, with the way to the plans. Cards with a drawing each.
 */
export function FeatureList({ withLinks = true }: Readonly<{ withLinks?: boolean }>) {
  const features = useFeatures();
  const all = features.data?.features ?? [];
  return (
    <>
      {features.isPending && <ListSkeleton />}
      {features.isError && (
        <LoadError message={Copy.loadFailed} onRetry={() => void features.refetch()} />
      )}
      {features.data && (
        <div className="grid gap-8">
          <Group
            title={Copy.yours}
            items={all.filter((state) => state.included)}
            links={withLinks}
          />
          <Group title={Copy.others} items={all.filter((state) => !state.included)} links={false} />
        </div>
      )}
    </>
  );
}

const STAGGER = 0.05;
const MAX_STAGGERED = 8;

interface GroupProps {
  title: string;
  items: readonly FeatureState[];
  links: boolean;
}

function Group({ title, items, links }: Readonly<GroupProps>) {
  if (items.length === 0) return null;
  return (
    <section className="grid gap-3">
      <h2 className="text-lg">{title}</h2>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {items.map((state, index) => (
          <m.li
            key={state.feature}
            className="grid content-start gap-3 rounded-2xl bg-card p-5 shadow-card"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(index, MAX_STAGGERED) * STAGGER }}
          >
            <FeatureArt state={state} />
            {state.included ? <FeatureRow state={state} /> : <LockedFeature state={state} />}
            {links && <ConfigLinks feature={state.feature} />}
          </m.li>
        ))}
      </ul>
    </section>
  );
}

function FeatureArt({ state }: Readonly<{ state: FeatureState }>) {
  const Icon = FEATURE_ICON[state.feature];
  return (
    <span
      className={`grid size-12 place-items-center rounded-2xl ${state.included ? 'bg-jade-soft text-jade-ink' : 'bg-muted text-muted-foreground'}`}
    >
      <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}

function FeatureRow({ state }: Readonly<{ state: FeatureState }>) {
  const save = useSaveFeature();
  const text = Copy.items[state.feature];
  return (
    <SwitchRow
      id={`feature-${state.feature}`}
      label={text.label}
      hint={text.hint}
      checked={state.enabled}
      disabled={save.isPending}
      onChange={(enabled) => {
        save.mutate({ feature: state.feature, enabled }, feedback);
      }}
    />
  );
}

/** Outside the plan: what it does, the plan that has it, and the way there. */
function LockedFeature({ state }: Readonly<{ state: FeatureState }>) {
  const text = Copy.items[state.feature];
  return (
    <div className="grid gap-2">
      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        {text.label}
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
          {Copy.planTag(PLAN_LABEL[state.plan] ?? state.plan)}
        </span>
      </p>
      <p className="text-sm text-muted-foreground">{text.hint}</p>
      <Link to={Route.billing} className="text-sm font-medium underline underline-offset-4">
        {Copy.seePlans}
      </Link>
    </div>
  );
}

/** Where each feature is configured (H-52 deposits; H-56 the automatic messages). */
const CONFIG_LINKS: Partial<Record<FeatureKey, readonly { to: string; label: string }[]>> = {
  [FeatureKey.sessionPixCharge]: [{ to: Route.deposits, label: DepositsCopy.title }],
  [FeatureKey.pixDeposit]: [
    { to: Route.depositSettings, label: DepositsCopy.settingsLink },
    { to: Route.deposits, label: DepositsCopy.title },
  ],
  [FeatureKey.qualityReport]: [{ to: Route.quality, label: Copy.open }],
  [FeatureKey.leadFollowUp]: [{ to: Route.growth, label: Copy.configure }],
  [FeatureKey.reviewRequest]: [{ to: Route.growth, label: Copy.configure }],
  [FeatureKey.returnAlert]: [{ to: Route.clinicServices, label: Copy.configureServices }],
  [FeatureKey.reactivation]: [{ to: Route.reactivation, label: ReactivationCopy.title }],
  [FeatureKey.serviceDiscounts]: [{ to: Route.clinicDiscounts, label: Copy.configure }],
};

function ConfigLinks({ feature }: Readonly<{ feature: FeatureKey }>) {
  const links = CONFIG_LINKS[feature];
  if (!links) return null;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      {links.map((link) => (
        <Link
          key={link.to}
          to={link.to}
          className="text-sm font-medium underline underline-offset-4"
        >
          {link.label}
        </Link>
      ))}
    </div>
  );
}
