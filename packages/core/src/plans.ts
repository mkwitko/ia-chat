// Plans, franchises and prices (spec 01, "Planos"): the single source for the worker, the API,
// the panel and the public site. Money in integer cents.

export const PlanId = {
  essencial: 'essencial',
  agenda: 'agenda',
  pro: 'pro',
  clinica: 'clinica',
} as const;
export type PlanId = (typeof PlanId)[keyof typeof PlanId];

export interface PlanTerms {
  /** Conversations included per month. */
  franchise: number;
  /** Price of each conversation above the franchise. */
  overageCents: number;
  monthlyCents: number;
}

export const PLANS = {
  [PlanId.essencial]: { franchise: 300, overageCents: 40, monthlyCents: 19_700 },
  [PlanId.agenda]: { franchise: 500, overageCents: 40, monthlyCents: 29_700 },
  [PlanId.pro]: { franchise: 1000, overageCents: 35, monthlyCents: 49_700 },
  [PlanId.clinica]: { franchise: 1000, overageCents: 35, monthlyCents: 69_700 },
} as const satisfies Record<PlanId, PlanTerms>;

/**
 * One-time setup fee (taxa de implantação; owner decision, 30/11/2026), charged once with the first
 * month when the client subscribes. There is no free trial: the client pays from day one.
 */
export const SETUP_FEE = 49_700;

/** The fee is split in two interest-free installments, with the 1st and the 2nd month (owner, 30/11/2026). */
export const SETUP_FEE_INSTALLMENTS = 2;
export const SETUP_FEE_INSTALLMENT = SETUP_FEE / SETUP_FEE_INSTALLMENTS;

/**
 * The first charge of a new client: the first installment of the fee plus the first month, with
 * the Clínica extras the tenant already has.
 */
export const firstChargeCents = (plan: PlanId, professionals = 1): number =>
  SETUP_FEE_INSTALLMENT + subscriptionCents(plan, professionals);

/**
 * Owner decision (30/11/2026): if the assistant is not answering patients within this many business
 * days after the fee is paid, for reasons on our side, the fee is refunded (by the operator).
 */
export const SETUP_GUARANTEE_BUSINESS_DAYS = 7;

/**
 * Plans a customer can subscribe to: all four since 30/11/2026 (owner decision); features not
 * shipped yet show "em breve" inside the plan description (spec 01).
 */
export const SELLABLE_PLANS = [
  PlanId.essencial,
  PlanId.agenda,
  PlanId.pro,
  PlanId.clinica,
] as const;

/** Professionals included in Clínica; the other plans have one and no add-on (founder/pricing.md). */
export const CLINICA_INCLUDED_PROFESSIONALS = 2;

/** Each Clínica professional beyond the included ones adds this price and franchise. */
export const EXTRA_PROFESSIONAL = { franchise: 250, monthlyCents: 14_700 } as const;

/** One professional on every plan but Clínica, which has no ceiling (extras are billed). */
const SINGLE_PROFESSIONAL = 1;

/** Whether a tenant with `count` professionals may add one more. */
export function canAddProfessional(plan: PlanId, count: number): boolean {
  return plan === PlanId.clinica || count < SINGLE_PROFESSIONAL;
}

/** Clínica professionals beyond the included ones, each billed at EXTRA_PROFESSIONAL. */
export function extraProfessionals(plan: PlanId, count: number): number {
  return plan === PlanId.clinica ? Math.max(0, count - CLINICA_INCLUDED_PROFESSIONALS) : 0;
}

/** The monthly subscription value: the plan plus each Clínica extra professional (H-60). */
export function subscriptionCents(plan: PlanId, professionals: number): number {
  return (
    PLANS[plan].monthlyCents +
    extraProfessionals(plan, professionals) * EXTRA_PROFESSIONAL.monthlyCents
  );
}

/** Conversations included per month: the plan's plus each Clínica extra's. */
export function franchiseOf(plan: PlanId, professionals = 1): number {
  return (
    PLANS[plan].franchise + extraProfessionals(plan, professionals) * EXTRA_PROFESSIONAL.franchise
  );
}

/** Share of the franchise that triggers the first warning (spec 01). */
export const WARNING_PERCENT = 80;
const FULL_PERCENT = 100;

export interface UsageStatus {
  franchise: number;
  /** Not capped at 100: 116 means 16% above the franchise. */
  percent: number;
  warning: boolean;
  full: boolean;
  overageConversations: number;
  overageCents: number;
  /** Overage passed the owner's cap: the assistant stops calling the model. */
  restricted: boolean;
}

export interface UsageInput {
  plan: PlanId;
  conversations: number;
  /** Owner's overage cap in cents; null means no cap. */
  capCents: number | null;
  /** Professionals of the tenant: Clínica extras add to the franchise. Default one. */
  professionals?: number;
}

export function usageStatus({
  plan,
  conversations,
  capCents,
  professionals,
}: UsageInput): UsageStatus {
  const unit = PLANS[plan].overageCents;
  const franchise = franchiseOf(plan, professionals);
  const overageConversations = Math.max(0, conversations - franchise);
  const overageCents = overageConversations * unit;
  return {
    franchise,
    percent: Math.floor((conversations * FULL_PERCENT) / franchise),
    warning: conversations * FULL_PERCENT >= franchise * WARNING_PERCENT,
    full: conversations >= franchise,
    overageConversations,
    overageCents,
    restricted: capCents !== null && overageCents > capCents,
  };
}

/** The usage month key: its first day, UTC (hypothesis H-17). */
export function monthOf(at: Date): Date {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1));
}
