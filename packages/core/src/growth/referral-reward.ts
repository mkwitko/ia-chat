import { PaymentState, type ProviderPayment } from '../billing/provider.ts';
import { PlanId } from '../plans.ts';

// Referral reward (owner decision, 03/12/2026; H-74, H-75): a percentage off ONE monthly fee,
// never off the setup fee. The referred business gets it on its first month; the referrer gets the
// same percentage (the referred business's plan) on its next month, after the referred business's
// first payment is confirmed. Money in integer cents.

/** Progressive by the plan the referred business subscribes to. */
export const REFERRAL_DISCOUNT_PERCENT = {
  [PlanId.essencial]: 20,
  [PlanId.agenda]: 30,
  [PlanId.pro]: 40,
  [PlanId.clinica]: 50,
} as const satisfies Record<PlanId, number>;

const WHOLE = 100;
const CNPJ_LENGTH = 14;
/** The first 8 digits of a CNPJ name the company; the rest are the branch and check digits. */
const CNPJ_ROOT_LENGTH = 8;

/** What the customer pays after `percent` off, rounded down: the odd cent goes to the customer. */
export const afterDiscountCents = (cents: number, percent: number): number =>
  Math.floor((cents * (WHOLE - percent)) / WHOLE);

/** The discount in cents (rounded up, the mirror of `afterDiscountCents`). */
export const discountCents = (cents: number, percent: number): number =>
  cents - afterDiscountCents(cents, percent);

/**
 * Anti-fraud (H-75): the same CPF/CNPJ, or two CNPJs of the same company (same root, another
 * branch), is the same holder and earns nothing. Unknown documents are not the same holder.
 */
export function sameHolder(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const bothCnpj = a.length === CNPJ_LENGTH && b.length === CNPJ_LENGTH;
  return bothCnpj && a.slice(0, CNPJ_ROOT_LENGTH) === b.slice(0, CNPJ_ROOT_LENGTH);
}

/**
 * The monthly invoice that takes the referrer's next credit: the earliest open subscription invoice
 * not credited yet. One credit per invoice, so credits never stack on one month; the rest wait.
 */
export function nextCreditPayment(
  payments: readonly ProviderPayment[],
  credited: ReadonlySet<string>,
): ProviderPayment | undefined {
  return payments
    .filter((p) => p.subscriptionId !== null && p.state === PaymentState.pending)
    .filter((p) => !credited.has(p.id))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
}
