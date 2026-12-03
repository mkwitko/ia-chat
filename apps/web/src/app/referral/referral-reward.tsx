import {
  BadgePercent,
  CircleCheck,
  Clock,
  Store,
  UserPlus,
  Ban,
  type LucideIcon,
} from 'lucide-react';
import { formatCents } from '@/lib/money';
import { PLAN_LABEL } from '../billing/billing-copy';
import { ReferralCopy as Copy } from './referral-copy';

// H-74 to H-76: the discount table by plan, the businesses that opened an account with the link
// (name and state only) and the credits earned and applied. Mirrors GET /api/growth/referral.

export const ReferralState = {
  signed_up: 'signed_up',
  activated: 'activated',
  subscribed: 'subscribed',
  ineligible: 'ineligible',
} as const;
export type ReferralState = (typeof ReferralState)[keyof typeof ReferralState];

export interface RewardView {
  discounts: { plan: string; percent: number }[];
  referrals: { name: string; state: ReferralState; since: string }[];
  applied: { dueDate: string; percent: number; discountCents: number }[];
  credits: { earned: number; applied: number; waiting: number };
}

export const CARD = 'grid content-start gap-3 rounded-2xl bg-card p-5 shadow-card md:p-6';
const TILE = 'grid size-12 place-items-center rounded-2xl';
const JADE = 'bg-jade-soft text-jade-ink';
const MUTED = 'bg-muted text-muted-foreground';

const STATE_ICON = {
  [ReferralState.signed_up]: UserPlus,
  [ReferralState.activated]: Clock,
  [ReferralState.subscribed]: CircleCheck,
  [ReferralState.ineligible]: Ban,
} as const satisfies Record<ReferralState, LucideIcon>;

function IconTile({ icon: Icon, tone = JADE }: Readonly<{ icon: LucideIcon; tone?: string }>) {
  return (
    <span className={`${TILE} ${tone}`}>
      <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}

export function DiscountTable({ view }: Readonly<{ view: RewardView }>) {
  return (
    <section className="grid gap-3 lg:col-span-3" aria-labelledby="referral-discounts">
      <h2 id="referral-discounts" className="text-lg">
        {Copy.discountsHeading}
      </h2>
      <p className="text-sm text-muted-foreground">{Copy.discountsIntro}</p>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {view.discounts.map((row) => (
          <li
            key={row.plan}
            className="grid content-start gap-3 rounded-2xl bg-card p-5 shadow-card"
          >
            <IconTile icon={BadgePercent} />
            <p className="text-sm font-medium">{PLAN_LABEL[row.plan] ?? row.plan}</p>
            <p className="text-3xl font-semibold tabular-nums">{Copy.percentOff(row.percent)}</p>
            <p className="text-sm text-muted-foreground">{Copy.offFirstMonth}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ReferralList({ view }: Readonly<{ view: RewardView }>) {
  return (
    <section className={`${CARD} lg:col-span-2`} aria-labelledby="referral-list">
      <h2 id="referral-list" className="text-lg">
        {Copy.referralsHeading}
      </h2>
      {view.referrals.length === 0 ? (
        <div className="grid justify-items-center gap-3 py-6 text-center">
          <IconTile icon={Store} tone={MUTED} />
          <p className="max-w-sm text-sm text-muted-foreground">{Copy.referralsEmpty}</p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {view.referrals.map((row) => (
            <li key={`${row.name}-${row.since}`} className="flex items-center gap-3">
              <IconTile
                icon={STATE_ICON[row.state]}
                tone={row.state === ReferralState.ineligible ? MUTED : JADE}
              />
              <div className="grid min-w-0">
                <p className="truncate font-medium">{row.name}</p>
                <p className="text-sm text-muted-foreground">
                  {Copy.states[row.state]} · {Copy.since(row.since)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function CreditsCard({ view }: Readonly<{ view: RewardView }>) {
  const { credits } = view;
  return (
    <section className={CARD} aria-labelledby="referral-credits">
      <h2 id="referral-credits" className="text-lg">
        {Copy.creditsHeading}
      </h2>
      <p className="text-4xl font-semibold tabular-nums">{credits.earned}</p>
      <p className="text-sm text-muted-foreground">{Copy.creditsEarned(credits.earned)}</p>
      {view.applied.length > 0 && (
        <ul className="grid gap-1 text-sm">
          {view.applied.map((credit) => (
            <li key={credit.dueDate}>
              {Copy.creditLine(credit.dueDate, formatCents(credit.discountCents), credit.percent)}
            </li>
          ))}
        </ul>
      )}
      {credits.waiting > 0 && (
        <p className="text-sm text-muted-foreground">{Copy.creditsWaiting(credits.waiting)}</p>
      )}
    </section>
  );
}
