import { Link } from 'react-router';
import { Route } from '@/routes';
import { PLAN_LABEL } from '../billing/billing-copy';
import { SwitchRow } from '../growth/switch-row';
import { feedback } from '../setup/feedback';
import { useFeatures, useSaveFeature, type FeatureKey, type FeatureState } from './features-api';
import { FeaturesCopy as Copy } from './features-copy';

/**
 * H-56 (owner, 19/12/2026: the Recursos screen is gone): each screen that owns a feature shows
 * its switch in place; outside the plan it shows what the feature does and the plan that has it.
 */
export function FeatureSwitch({ feature }: Readonly<{ feature: FeatureKey }>) {
  const state = useFeatures().data?.features.find((one) => one.feature === feature);
  if (!state) return null;
  return state.included ? <FeatureRow state={state} /> : <LockedFeature state={state} />;
}

/** Several switches, one under the other. */
export function FeatureSwitches({ features }: Readonly<{ features: readonly FeatureKey[] }>) {
  return (
    <div className="grid gap-4">
      {features.map((feature) => (
        <FeatureSwitch key={feature} feature={feature} />
      ))}
    </div>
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
