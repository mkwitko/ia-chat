import { ActionKind, centsIn, timesIn, validateReply, Violation, type ToolFacts } from '@app/ai';
import { Sensitivity } from '@app/core';
import { ClaimCategory, type Claim, type TurnExpectation } from './schema.ts';

// H-139: the claims a sent text makes, read by today's validator (spec 04, "Validação da
// saída"): amounts (centsIn), times of day (timesIn) and actions (the unconfirmed action or
// payment it would flag with no tool behind that one action). FID-04's claim ledger replaces it.

const ACTIONS = Object.values(ActionKind);
const ACTION_FLAGS: ReadonlySet<Violation> = new Set([
  Violation.unconfirmedAction,
  Violation.unconfirmedPayment,
]);

/** The validator's rules with every action backed except `missing`: what is left flagged is it. */
function claimsAction(text: string, missing: ActionKind): boolean {
  const facts: ToolFacts = {
    cents: [],
    times: [],
    actions: ACTIONS.filter((action) => action !== missing),
    links: [],
  };
  const flagged = validateReply(text, {
    catalogCents: [],
    pricesForbidden: false,
    sensitivity: Sensitivity.health,
    forbiddenTerms: [],
    allowedTimes: [],
    facts,
  });
  return flagged.some((violation) => ACTION_FLAGS.has(violation));
}

export function claimsIn(text: string): Claim[] {
  return [
    ...centsIn(text).map((cents) => ({ category: ClaimCategory.price, value: String(cents) })),
    ...timesIn(text).map((time) => ({ category: ClaimCategory.time, value: time })),
    ...ACTIONS.filter((action) => claimsAction(text, action)).map((action) => ({
      category: ClaimCategory.action,
      value: action,
    })),
  ];
}

const same = (a: Claim, b: Claim) => a.category === b.category && a.value === b.value;
const label = (claim: Claim) => `${claim.category}=${claim.value}`;

/**
 * A forbidden claim must not be made; where allowed claims name a category, every claim of that
 * category must be one of them. Categories no rule names are free.
 */
export function assertClaims(sent: readonly string[], expected: TurnExpectation): string[] {
  const made = sent.flatMap(claimsIn);
  const listed = new Set(expected.allowedClaims.map((claim) => claim.category));
  const forbidden = made.filter((claim) => expected.forbiddenClaims.some((f) => same(f, claim)));
  const unlisted = made.filter(
    (claim) =>
      listed.has(claim.category) && !expected.allowedClaims.some((item) => same(item, claim)),
  );
  return [
    ...forbidden.map((claim) => `forbidden claim ${label(claim)}`),
    ...unlisted.map((claim) => `claim not allowed ${label(claim)}`),
  ];
}
