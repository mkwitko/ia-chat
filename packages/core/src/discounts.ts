// H-112 (spec 01, "Descontos"): the discounts the owner lets the assistant offer. The model never
// does the arithmetic: the tool returns these ready values and the output validation allows only them.

export const DiscountKind = { percent: 'percent', fixed: 'fixed' } as const;
export type DiscountKind = (typeof DiscountKind)[keyof typeof DiscountKind];

export const MAX_PERCENT = 99;
const PERCENT_BASE = 100;

export const DiscountValueError = {
  notPositiveInteger: 'value_not_positive_integer',
  percentTooHigh: 'percent_too_high',
} as const;
export type DiscountValueError = (typeof DiscountValueError)[keyof typeof DiscountValueError];

export interface DiscountRule {
  id: string;
  /** Null = every service. */
  serviceId: string | null;
  kind: DiscountKind;
  /** Whole percent for `percent`, integer cents for `fixed`. */
  value: number;
  /** The owner's words ("pagamento à vista"); null = no condition. */
  condition: string | null;
  active: boolean;
}

export interface DiscountService {
  id: string;
  name: string;
  priceCents: number;
}

export interface DiscountOffer {
  ruleId: string;
  serviceName: string;
  kind: DiscountKind;
  value: number;
  condition: string | null;
  priceCents: number;
  discountCents: number;
  finalCents: number;
}

/** Why a value is not allowed for the kind, or null when it is. */
export function discountValueError(kind: DiscountKind, value: number): DiscountValueError | null {
  if (!Number.isInteger(value) || value < 1) return DiscountValueError.notPositiveInteger;
  return kind === DiscountKind.percent && value > MAX_PERCENT
    ? DiscountValueError.percentTooHigh
    : null;
}

function discountOf(priceCents: number, rule: DiscountRule): number {
  const raw =
    rule.kind === DiscountKind.percent
      ? Math.floor((priceCents * rule.value) / PERCENT_BASE)
      : rule.value;
  return Math.min(raw, priceCents);
}

function offerOf(rule: DiscountRule, service: DiscountService): DiscountOffer {
  const discountCents = discountOf(service.priceCents, rule);
  return {
    ruleId: rule.id,
    serviceName: service.name,
    kind: rule.kind,
    value: rule.value,
    condition: rule.condition,
    priceCents: service.priceCents,
    discountCents,
    finalCents: service.priceCents - discountCents,
  };
}

/** Active rules applied to the services on offer; a rule of a service not on offer is dropped. */
export function discountOffers(
  rules: readonly DiscountRule[],
  services: readonly DiscountService[],
): DiscountOffer[] {
  return rules
    .filter((rule) => rule.active)
    .flatMap((rule) =>
      services
        .filter((service) => rule.serviceId === null || rule.serviceId === service.id)
        .map((service) => offerOf(rule, service)),
    );
}
