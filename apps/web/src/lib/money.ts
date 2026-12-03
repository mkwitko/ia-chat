import { locale } from '@/i18n/locale';
// Money is whole cents everywhere (CLAUDE.md); the panel only formats and parses reais.

const CENTS_PER_REAL = 100;
const BRL = new Intl.NumberFormat(locale, { style: 'currency', currency: 'BRL' });
// "180", "180,50", "1.200,00", "R$ 180", "R$ 180," (mid-typing): optional thousands dots and cents.
const REAIS = /^(?:R\$\s?)?(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{0,2}))?$/;
const DOTS = /\./g;
const PAD = 2;
const NOTHING = '';
const COMMA = ',';
const PREFIX = 'R$ ';
// R$ 9.999.999,99 is far above any service, package or cap.
const MAX_REAIS_DIGITS = 7;
// Brazilian grouping (the panel locale): dots for thousands, the comma is the cents.
const GROUPED = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
const LEADING_ZEROS = /^0+(?=\d)/;
const onlyDigits = (text: string) => text.replaceAll(/\D/g, NOTHING);

export function formatCents(cents: number): string {
  return BRL.format(cents / CENTS_PER_REAL);
}

/** Cents from what the professional typed, or null when it is not a price. */
export function parseReais(text: string): number | null {
  const match = REAIS.exec(text.trim());
  if (!match) return null;
  const [, reais = '0', cents = '0'] = match;
  return Number(reais.replace(DOTS, NOTHING)) * CENTS_PER_REAL + Number(cents.padEnd(PAD, '0'));
}

/**
 * "R$ 1.200,50" as the professional types: dots are thousands (as in Brazil), the first comma
 * starts the cents (two at most). A pasted "R$ 180,00" or "180" keeps its value.
 */
export function maskReais(typed: string): string {
  const [whole = NOTHING, ...rest] = typed.split(COMMA);
  const reais = onlyDigits(whole).replace(LEADING_ZEROS, NOTHING).slice(0, MAX_REAIS_DIGITS);
  const hasComma = rest.length > 0;
  if (!reais && !hasComma) return NOTHING;
  const grouped = GROUPED.format(Number(reais));
  const cents = hasComma ? COMMA + onlyDigits(rest.join(NOTHING)).slice(0, PAD) : NOTHING;
  return `${PREFIX}${grouped}${cents}`;
}

/** The editable, masked form of a price: "R$ 180" or "R$ 180,50". */
export function centsToInput(cents: number): string {
  const reais = Math.trunc(cents / CENTS_PER_REAL);
  const rest = cents % CENTS_PER_REAL;
  const typed = rest ? `${String(reais)},${String(rest).padStart(PAD, '0')}` : String(reais);
  return maskReais(typed);
}
