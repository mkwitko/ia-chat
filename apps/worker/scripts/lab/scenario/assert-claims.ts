import { checkReply, type ReplyRules } from '@app/ai';
import { Sensitivity } from '@app/core';
import { claimSchema, type Claim, type TurnExpectation } from './schema.ts';

// H-139, FID-05: the claims a sent text makes, read by FID-04's claim ledger (`checkReply`,
// spec 04 "Validação da saída") with no evidence at all, so nothing is excused. Only the
// categories a scenario can name (price, time, action, payment) with a value in the scenario's
// format are kept; a day with a time also yields its HH:MM claim.

const NO_EVIDENCE: ReplyRules = {
  catalogCents: [],
  pricesForbidden: false,
  sensitivity: Sensitivity.health,
  forbiddenTerms: [],
  allowedTimes: [],
  facts: { cents: [], times: [], actions: [], links: [] },
};

export function claimsIn(text: string): Claim[] {
  return checkReply(text, NO_EVIDENCE).claims.flatMap(({ category, value }) => {
    const parsed = claimSchema.safeParse({ category, value });
    return parsed.success ? [parsed.data] : [];
  });
}

const same = (a: Claim, b: Claim) => a.category === b.category && a.value === b.value;
const label = (claim: Claim) => `${claim.category}=${claim.value}`;

/** The claims of the sent texts that a list of expected claims names. */
export const madeOf = (sent: readonly string[], listed: readonly Claim[]): Claim[] =>
  sent.flatMap(claimsIn).filter((claim) => listed.some((item) => same(item, claim)));

/**
 * A forbidden claim must not be made; where allowed claims name a category, every claim of that
 * category must be one of them. Categories no rule names are free.
 */
export function assertClaims(sent: readonly string[], expected: TurnExpectation): string[] {
  const made = sent.flatMap(claimsIn);
  const listed = new Set(expected.allowedClaims.map((claim) => claim.category));
  const forbidden = madeOf(sent, expected.forbiddenClaims);
  const unlisted = made.filter(
    (claim) =>
      listed.has(claim.category) && !expected.allowedClaims.some((item) => same(item, claim)),
  );
  return [
    ...forbidden.map((claim) => `forbidden claim ${label(claim)}`),
    ...unlisted.map((claim) => `claim not allowed ${label(claim)}`),
  ];
}
