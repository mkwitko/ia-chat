import { toast } from 'sonner';
import { CircleCheck, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useChangePlan, useSubscribe, type Billing, type BillingPlan } from './billing-api';
import { BillingCopy as Copy, PLAN_LABEL } from './billing-copy';
import { onBillingError } from './billing-errors';
import { useFeatures, type FeatureState } from '../features/features-api';
import { FeaturesCopy } from '../features/features-copy';

export function Plans({ billing }: Readonly<{ billing: Billing }>) {
  const subscribe = useSubscribe();
  const change = useChangePlan();
  const pending = subscribe.isPending || change.isPending;
  // Before activation a chosen plan changes for free (the fee does not depend on it).
  const chosen = billing.subscribed || billing.awaitingActivation;
  const choose = (plan: string) => {
    const action = chosen ? change : subscribe;
    const done = chosen ? Copy.planChanged : firstDone(billing);
    action.mutate(plan, { onSuccess: () => toast.success(done), onError: onBillingError });
  };
  const features = useFeatures().data?.features ?? [];
  return (
    <section className="grid gap-3">
      <h2 className="text-lg">{Copy.choosePlan}</h2>
      {billing.setupFeeDue && !chosen && <SetupFeeNote billing={billing} />}
      {chosen && <p className="text-sm text-muted-foreground">{planNote(billing)}</p>}
      <ul className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
        {billing.plans.map((plan) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            billing={billing}
            features={features}
            disabled={pending}
            onChoose={choose}
          />
        ))}
      </ul>
    </section>
  );
}

/** The fee alone when the plan is chosen; the first month when the assistant is turned on. */
const firstDone = (billing: Billing) => (billing.setupFeeDue ? Copy.contracted : Copy.subscribed);

function planNote(billing: Billing): string {
  if (billing.awaitingActivation) return Copy.awaitingNote;
  return billing.firstMonthOpen ? Copy.firstChargeOpen : Copy.changeNote;
}

/** The fee, its installments and the guarantee (owner decisions, 30/11/2026 and 03/12/2026). */
function SetupFeeNote({ billing }: Readonly<{ billing: Billing }>) {
  const fee = { total: billing.setupFeeCents, count: billing.setupFeeInstallments };
  const each = billing.setupFeeInstallmentCents;
  return (
    <div className="grid gap-1 rounded-xl bg-jade-soft/50 px-4 py-3 text-sm">
      {billing.trialAvailable && (
        <p className="font-medium">{Copy.trialFirst(billing.trialDays)}</p>
      )}
      <p>{Copy.setupFee(fee)}</p>
      <ul className="grid gap-0.5 font-medium tabular-nums">
        {feeLines(billing.trialEndsAt, each).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className="text-muted-foreground">{Copy.guarantee(billing.setupGuaranteeBusinessDays)}</p>
    </div>
  );
}

/** H-266: after the free days the fee and the month are charged together, when they end. */
function feeLines(trialEndsAt: string | null, each: number): string[] {
  if (!trialEndsAt) return [Copy.setupToday(each), Copy.setupNextMonth(each), Copy.setupMonthly];
  const over = new Date(trialEndsAt) <= new Date();
  const first = over ? Copy.afterTrialNow(each) : Copy.afterTrial(each, trialEndsAt);
  return [first, Copy.afterTrialNext(each)];
}

interface PlanCardProps {
  plan: BillingPlan;
  billing: Billing;
  /** Features, each with the lowest plan that has it. */
  features: readonly FeatureState[];
  disabled: boolean;
  onChoose: (plan: string) => void;
}

/** Owner, 02/12/2026 (reference image): price on top, what is in and out, one button at the bottom. */
function PlanCard({ plan, billing, features, disabled, onChoose }: Readonly<PlanCardProps>) {
  const chosen = billing.subscribed || billing.awaitingActivation;
  const current = plan.id === billing.plan && chosen;
  const rank = (id: string) => billing.plans.findIndex((one) => one.id === id);
  return (
    <li
      className={cn(
        'relative grid content-start gap-4 rounded-3xl border p-6 shadow-card',
        current ? 'border-transparent bg-primary text-primary-foreground' : 'bg-card',
      )}
    >
      {current && <CurrentBadge />}
      <PlanHeader plan={plan} current={current} />
      <FirstCharge billing={billing} />
      <ul className="grid gap-2 border-t border-dashed border-current/20 pt-4 text-sm">
        <Point on text={Copy.conversations(plan.franchise)} />
        {features.map((feature) => (
          <Point
            key={feature.feature}
            on={rank(plan.id) >= rank(feature.plan)}
            text={FeaturesCopy.items[feature.feature].label}
          />
        ))}
      </ul>
      {!current && !billing.firstMonthOpen && (
        <ChooseButton
          chosen={chosen}
          disabled={disabled}
          onClick={() => {
            onChoose(plan.id);
          }}
        />
      )}
    </li>
  );
}

interface ChooseProps {
  chosen: boolean;
  disabled: boolean;
  onClick: () => void;
}

function ChooseButton({ chosen, disabled, onClick }: Readonly<ChooseProps>) {
  return (
    <Button
      className="mt-2 w-full"
      variant={chosen ? 'outline' : 'default'}
      disabled={disabled}
      onClick={onClick}
    >
      {chosen ? Copy.change : Copy.subscribe}
    </Button>
  );
}

function PlanHeader({ plan, current }: Readonly<{ plan: BillingPlan; current: boolean }>) {
  const quiet = current ? 'opacity-70' : 'text-muted-foreground';
  return (
    <div className="grid justify-items-center gap-1 text-center">
      <p className="text-lg font-semibold">{PLAN_LABEL[plan.id] ?? plan.id}</p>
      <p className="flex items-baseline gap-1">
        <span className="text-4xl font-semibold tracking-tight tabular-nums">
          {Copy.priceShort(plan.monthlyCents)}
        </span>
        <span className={cn('text-sm', quiet)}>{Copy.perMonth}</span>
      </p>
      <p className={cn('text-xs', quiet)}>{Copy.overage(plan.overageCents)}</p>
    </div>
  );
}

function Point({ on, text }: Readonly<{ on: boolean; text: string }>) {
  const Icon = on ? CircleCheck : X;
  return (
    <li className={cn('flex items-start gap-2', !on && 'opacity-50')}>
      <Icon className={cn('mt-0.5 size-4 shrink-0', on && 'text-jade')} aria-hidden="true" />
      <span>
        <span className="sr-only">{on ? Copy.included : Copy.notIncluded} </span>
        {text}
      </span>
    </li>
  );
}

function CurrentBadge() {
  return (
    <span className="absolute top-4 right-4 rounded-full bg-sun px-2.5 py-0.5 text-xs font-semibold text-sun-ink">
      {Copy.current}
    </span>
  );
}

/** Before a plan is chosen: the fee's first installment now, the month on activation. */
function FirstCharge({ billing }: Readonly<{ billing: Billing }>) {
  if (!billing.setupFeeDue || billing.subscribed || billing.awaitingActivation) return null;
  return (
    <p className="text-center text-xs text-pretty tabular-nums">
      {(billing.trialEndsAt ? Copy.firstBoth : Copy.firstCharge)(billing.setupFeeInstallmentCents)}
    </p>
  );
}
