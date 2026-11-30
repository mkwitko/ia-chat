import { Link } from 'react-router';
import { Route } from '@/routes';
import { DepositsCopy } from '../deposits/deposits-copy';
import { AccountCopy } from '../account-settings/account-copy';
import { ReactivationCopy } from '../reactivation/reactivation-copy';
import { PLAN_LABEL } from '../billing/billing-copy';
import { SwitchRow } from '../growth/switch-row';
import { ListSkeleton, LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { feedback } from '../setup/feedback';
import { FeatureKey, useFeatures, useSaveFeature, type FeatureState } from './features-api';
import { FeaturesCopy as Copy } from './features-copy';

/** Conta › Recursos (H-51): one switch per feature; outside the plan, the plan that has it. */
export function FeaturesScreen() {
  const features = useFeatures();
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.account, label: AccountCopy.title }}
    >
      {features.isPending && <ListSkeleton />}
      {features.isError && (
        <LoadError message={Copy.loadFailed} onRetry={() => void features.refetch()} />
      )}
      {features.data && (
        <ul className="grid gap-5">
          {features.data.features.map((state) => (
            <li key={state.feature} className="grid gap-2">
              <FeatureRow state={state} />
              {state.included && <ConfigLinks feature={state.feature} />}
            </li>
          ))}
        </ul>
      )}
    </EditorScreen>
  );
}

function FeatureRow({ state }: Readonly<{ state: FeatureState }>) {
  const save = useSaveFeature();
  const text = Copy.items[state.feature];
  const hint = state.included
    ? text.hint
    : `${text.hint} ${Copy.inPlan(PLAN_LABEL[state.plan] ?? state.plan)}.`;
  return (
    <SwitchRow
      id={`feature-${state.feature}`}
      label={text.label}
      hint={hint}
      checked={state.enabled}
      disabled={!state.included || save.isPending}
      onChange={(enabled) => {
        save.mutate({ feature: state.feature, enabled }, feedback);
      }}
    />
  );
}

/** Where each feature is configured (H-52 deposits; H-56 the automatic messages). */
const CONFIG_LINKS: Partial<Record<FeatureKey, readonly { to: string; label: string }[]>> = {
  [FeatureKey.pixDeposit]: [
    { to: Route.depositSettings, label: DepositsCopy.settingsLink },
    { to: Route.deposits, label: DepositsCopy.title },
  ],
  [FeatureKey.leadFollowUp]: [{ to: Route.growth, label: Copy.configure }],
  [FeatureKey.reviewRequest]: [{ to: Route.growth, label: Copy.configure }],
  [FeatureKey.reactivation]: [{ to: Route.reactivation, label: ReactivationCopy.title }],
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
          className="pl-8 text-sm font-medium underline underline-offset-4"
        >
          {link.label}
        </Link>
      ))}
    </div>
  );
}
