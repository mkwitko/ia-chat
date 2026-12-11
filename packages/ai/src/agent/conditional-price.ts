import { plain } from './price-reference.ts';

// H-90, H-190: a price the owner wrote only with a condition ("quem chega pelo site paga R$ 790")
// may be said only to a person who mentioned that condition. The profile holds it as text, so the
// condition is read from the text: "quem vem/chega pelo <word>" and the word is the key.
// H-193: clauses split on sentences and commas; possessives skipped; whole words compared.
// ponytail: only the "quem vem/chega pelo X" wording, matched on one keyword in the patient's
// words; other wordings ("à vista", "para estudante") stay with the prompt rule until the profile
// carries a structured condition.

/** An amount that holds only for those who fit `keyword` (plain lowercase, no accents). */
export interface ConditionalPrice {
  cents: number;
  keyword: string;
}

export interface PricedText {
  text: string;
  /** The package's own price, when the text is its name. */
  cents?: number;
}

// "quem vem pelo site", "clientes que vêm do meu Instagram": the word after the channel marker, past
// possessives and articles, is the key.
const COMES = '(?:vem|veem|veio|chega|chegam|chegou|vier|vierem)';
const OWNER_WORDS = '(?:(?:meu|minha|nosso|nossa|seu|sua|o|a|os|as) )*';
const CONDITION = new RegExp(
  String.raw`\b(?:quem|que) ${COMES} (?:pel[oa]s?|por|d[oa]s?) ${OWNER_WORDS}(\p{L}+)`,
  'u',
);
// ";", a line, "!", "?", a sentence's period or a comma, none of them inside a number ("1.200,00").
const CLAUSE_END = /[;\n!?]|\.(?!\d)|,(?!\d)/;

/** The amounts in one text: its own price (a package name) or those written in its clauses. A
 * condition clause with no amount ("quem chega pelo site, paga R$ 150") holds for the next one. */
function clausesOf(item: PricedText, centsIn: (text: string) => number[]) {
  let carried: string | undefined;
  return item.text.split(CLAUSE_END).flatMap((clause) => {
    const own = CONDITION.exec(plain(clause))?.[1];
    const amounts = item.cents === undefined ? centsIn(clause) : [item.cents];
    const keyword = own ?? (amounts.length ? carried : undefined);
    carried = amounts.length ? undefined : (own ?? carried);
    return amounts.map((cents) => ({ cents, keyword }));
  });
}

/** Conditional amounts: those in a clause with a condition, minus any amount also said without one. */
export function conditionalPrices(
  items: readonly PricedText[],
  centsIn: (text: string) => number[],
): ConditionalPrice[] {
  const all = items.flatMap((item) => clausesOf(item, centsIn));
  const open = new Set(all.filter(({ keyword }) => !keyword).map(({ cents }) => cents));
  return all.flatMap(({ cents, keyword }) =>
    keyword && !open.has(cents) ? [{ cents, keyword }] : [],
  );
}

/** The conditional amounts a reply may not say: the person never mentioned their condition. */
export function lockedCents(
  prices: readonly ConditionalPrice[],
  patientText: string,
): ReadonlySet<number> {
  const said = plain(patientText);
  const mentions = (keyword: string) => new RegExp(`\\b${keyword}\\b`).test(said);
  return new Set(prices.filter(({ keyword }) => !mentions(keyword)).map(({ cents }) => cents));
}
