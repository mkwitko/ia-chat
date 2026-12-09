import {
  CATEGORY_OF,
  ClaimCategory,
  HIGH_PRECISION,
  Support,
  type FoundClaim,
  type ResponseClaim,
} from './claims.ts';
import { EvidenceKind, usable, type Ledger } from './evidence.ts';
import type { Violation } from './violations.ts';

// FID-04 (H-144): deterministic, no model. Support comes from the checks, which read only
// usable evidence (authority, scope, validity); this links each claim to its evidence and decides.

const KINDS_OF: Partial<Record<ClaimCategory, readonly EvidenceKind[]>> = {
  [ClaimCategory.price]: [EvidenceKind.price, EvidenceKind.discount],
  [ClaimCategory.time]: [EvidenceKind.time, EvidenceKind.slot, EvidenceKind.appointment],
  [ClaimCategory.action]: [EvidenceKind.action],
  [ClaimCategory.payment]: [EvidenceKind.payment],
  [ClaimCategory.link]: [EvidenceKind.link],
};
const KEY_JOIN = '.';

export function verifyClaims(claims: readonly FoundClaim[], ledger?: Ledger): ResponseClaim[] {
  return claims.map((claim) => {
    const category = CATEGORY_OF[claim.violation];
    const evidenceIds =
      claim.support === Support.supported && ledger ? idsFor(claim, category, ledger) : [];
    return { ...claim, category, evidenceIds };
  });
}

function idsFor(claim: FoundClaim, category: ClaimCategory, { ledger, ctx }: Ledger): string[] {
  const kinds = KINDS_OF[category] ?? [];
  return ledger
    .filter((one) => kinds.includes(one.kind) && one.value === claim.value && usable(one, ctx))
    .map(({ id }) => id);
}

/** Contradicted always blocks; unsupported blocks only where it blocks today. */
export const blocks = ({ support, category }: ResponseClaim): boolean =>
  support === Support.contradicted ||
  (support === Support.unsupported && HIGH_PRECISION.has(category));

/** Unsupported in a low-precision category: its name is logged, nothing else. */
export const logsOnly = ({ support, category }: ResponseClaim): boolean =>
  support === Support.unsupported && !HIGH_PRECISION.has(category);

export const violationsWhere = (
  claims: readonly ResponseClaim[],
  test: (claim: ResponseClaim) => boolean,
): Violation[] => [...new Set(claims.filter(test).map(({ violation }) => violation))];

/** Log line: count per "category.support", never a value. */
export function tallyOf(claims: readonly ResponseClaim[]): Record<string, number> {
  const tally: Record<string, number> = {};
  for (const { category, support } of claims) {
    const key = [category, support].join(KEY_JOIN);
    tally[key] = (tally[key] ?? 0) + 1;
  }
  return tally;
}
