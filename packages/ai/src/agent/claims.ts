import { Violation } from './violations.ts';

// FID-04 (H-144): a reply decomposed into factual claims, each with its support.

export const ClaimCategory = {
  price: 'price',
  /** A time, or a day with a time. */
  time: 'time',
  /** A scheduling action said as done (booked, cancelled, rescheduled, confirmed). */
  action: 'action',
  payment: 'payment',
  link: 'link',
  /** Free slots, or an offer to consult them. */
  availability: 'availability',
  /** Someone else's appointment or data. */
  privacy: 'privacy',
  patientContext: 'patient_context',
  policy: 'policy',
  service: 'service',
  other: 'other',
} as const;
export type ClaimCategory = (typeof ClaimCategory)[keyof typeof ClaimCategory];

export const Support = {
  supported: 'supported',
  unsupported: 'unsupported',
  /** Authoritative evidence of the same kind and scope says otherwise. */
  contradicted: 'contradicted',
} as const;
export type Support = (typeof Support)[keyof typeof Support];

/** Violations a claim raises; the others (empty, markup, clinical...) are about form. */
export const CATEGORY_OF = {
  [Violation.forbiddenPrice]: ClaimCategory.price,
  [Violation.unknownPrice]: ClaimCategory.price,
  [Violation.unknownTime]: ClaimCategory.time,
  [Violation.unknownSlot]: ClaimCategory.time,
  [Violation.unconfirmedAction]: ClaimCategory.action,
  [Violation.unconfirmedPayment]: ClaimCategory.payment,
  [Violation.unknownLink]: ClaimCategory.link,
  [Violation.unbackedPaymentLink]: ClaimCategory.link,
  [Violation.unknownContact]: ClaimCategory.link,
  [Violation.wrongWeekday]: ClaimCategory.other,
  [Violation.unbackedClaim]: ClaimCategory.availability,
  [Violation.thirdParty]: ClaimCategory.privacy,
  [Violation.thirdPerson]: ClaimCategory.other,
  [Violation.unsentLink]: ClaimCategory.other,
  [Violation.unbackedRecord]: ClaimCategory.patientContext,
  [Violation.unbackedHandoff]: ClaimCategory.action,
} as const satisfies Partial<Record<Violation, ClaimCategory>>;
export type ClaimViolation = keyof typeof CATEGORY_OF;

/** H-144: the categories where an unsupported claim blocks, exactly the ones that block today. */
export const HIGH_PRECISION: ReadonlySet<ClaimCategory> = new Set([
  ClaimCategory.price,
  ClaimCategory.time,
  ClaimCategory.action,
  ClaimCategory.payment,
  ClaimCategory.link,
  ClaimCategory.availability,
  ClaimCategory.privacy,
]);

/** What an extractor found: the violation it raises when not supported. */
export interface FoundClaim {
  violation: ClaimViolation;
  /** In memory only (an amount, HH:MM, an action); never logged. */
  value: string;
  support: Support;
}

export interface ResponseClaim extends FoundClaim {
  category: ClaimCategory;
  evidenceIds: string[];
}

export const found = (violation: ClaimViolation, value: string, support: Support): FoundClaim => ({
  violation,
  value,
  support,
});

/** Backed or not, as today's check decided. */
export const backed = (violation: ClaimViolation, value: string, ok: boolean): FoundClaim =>
  found(violation, value, ok ? Support.supported : Support.unsupported);
