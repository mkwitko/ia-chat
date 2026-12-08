// H-85 (decisão do dono, 04/12/2026; spec 05): the professional decides what the patient pays
// ahead. Values mirror the Prisma enums `PrepaymentMode`, `DepositAmountKind`, `DepositMethod`.

export const PrepaymentMode = { none: 'none', deposit: 'deposit', full: 'full' } as const;
export type PrepaymentMode = (typeof PrepaymentMode)[keyof typeof PrepaymentMode];

export const DepositAmountKind = { fixed: 'fixed', percent: 'percent' } as const;
export type DepositAmountKind = (typeof DepositAmountKind)[keyof typeof DepositAmountKind];

export const DepositMethod = { pix: 'pix', card: 'card' } as const;
export type DepositMethod = (typeof DepositMethod)[keyof typeof DepositMethod];

export const MIN_PERCENT = 1;
export const MAX_PERCENT = 100;
const HUNDRED = 100;

export interface PrepaymentRule {
  mode: PrepaymentMode;
  amountKind: DepositAmountKind;
  /** Default deposit when the kind is fixed; null = only services with their own amount. */
  fixedCents: number | null;
  /** Default deposit when the kind is percent (1 to 100). */
  percent: number | null;
}

export interface PricedService {
  priceCents: number;
  /** This service's own fixed deposit (overrides the default). */
  depositCents: number | null;
  /** This service's own percent (overrides the default). */
  depositPercent: number | null;
}

const ofPrice = (price: number, percent: number) => Math.round((price * percent) / HUNDRED);

function depositOf(rule: PrepaymentRule, service: PricedService): number | null {
  if (service.depositCents) return service.depositCents;
  if (service.depositPercent) return ofPrice(service.priceCents, service.depositPercent);
  if (rule.amountKind === DepositAmountKind.percent)
    return rule.percent ? ofPrice(service.priceCents, rule.percent) : null;
  return rule.fixedCents;
}

function amountOf(rule: PrepaymentRule, service: PricedService): number | null {
  switch (rule.mode) {
    case PrepaymentMode.none:
      return null;
    case PrepaymentMode.full:
      return service.priceCents;
    case PrepaymentMode.deposit:
      return depositOf(rule, service);
    default: {
      const unknownMode: never = rule.mode;
      return unknownMode;
    }
  }
}

/** What the patient pays ahead for this service, in cents; null = nothing to charge. */
export function prepaymentCents(rule: PrepaymentRule, service: PricedService): number | null {
  const amount = amountOf(rule, service);
  if (!amount || amount <= 0) return null;
  return Math.min(amount, service.priceCents) || null;
}
