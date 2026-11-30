import { Link } from 'react-router';
import { Route } from '@/routes';
import { PLAN_LABEL } from '../billing/billing-copy';
import type { FeatureState } from './features-api';
import { FeaturesCopy as Copy } from './features-copy';

/** H-56: a screen that configures a feature says if it is on, and sends to Recursos to change it. */
export function FeatureStatus({ state }: Readonly<{ state: FeatureState }>) {
  const off = state.included ? Copy.status.off : Copy.inPlan(PLAN_LABEL[state.plan] ?? state.plan);
  return (
    <p className="text-sm" role="status">
      <span className="font-medium">{state.enabled ? Copy.status.on : off}</span>{' '}
      <Link to={Route.accountFeatures} className="underline underline-offset-4">
        {Copy.status.change}
      </Link>
    </p>
  );
}
