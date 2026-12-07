// H-112: a percentage said as a discount ("10% de desconto", "desconto de 15%"). Other percentages
// ("100% de atenção") are not claims about the price.
const PERCENT_BEFORE = /(\d{1,3})\s?%\s*(?:de\s+)?desconto/giu;
const PERCENT_AFTER = /desconto\s+(?:de\s+|até\s+)?(?:uns\s+)?(\d{1,3})\s?%/giu;

export function discountPercentsIn(text: string): number[] {
  return [...text.matchAll(PERCENT_BEFORE), ...text.matchAll(PERCENT_AFTER)].map(({ 1: value }) =>
    Number(value),
  );
}
