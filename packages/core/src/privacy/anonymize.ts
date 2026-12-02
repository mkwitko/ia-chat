// H-70 (LGPD): personal data becomes a placeholder in code, before a message reaches a model and
// again on what the model returns. Deterministic: regex plus the names we already know. It lowers
// the risk, it does not prove the text is free of personal data, so the prompt asks for the same.

export const Placeholder = {
  name: '[nome]',
  phone: '[telefone]',
  email: '[email]',
  cpf: '[cpf]',
  date: '[data]',
  time: '[hora]',
  address: '[endereço]',
  money: '[valor]',
} as const;
export type Placeholder = (typeof Placeholder)[keyof typeof Placeholder];

const MONTHS =
  'janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro';
const STREET = 'rua|r\\.|avenida|av\\.|travessa|alameda|pra[çc]a|rodovia|estrada|largo';
const MIN_NAME_PART = 3;
const NAME_STOP_PARTS = new Set(['dos', 'das', 'del', 'van', 'von']);
const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;

// Order matters: the longer, more specific shapes go first so digits are not read twice.
const PATTERNS: readonly (readonly [RegExp, Placeholder])[] = [
  [/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, Placeholder.cpf],
  [/R\$\s?\d[\d.,]*/g, Placeholder.money],
  [/\b\d[\d.,]*\s?reais\b/gi, Placeholder.money],
  [/\b\d{5}-?\d{3}\b/g, Placeholder.address],
  [
    new RegExp(String.raw`\b(?:${STREET})\s+[^,.\n]+(?:,\s*(?:n[º°o]?\.?\s*)?\d+)?`, 'gi'),
    Placeholder.address,
  ],
  [/(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?9?\s?\d{4}[-\s]?\d{4}\b/g, Placeholder.phone],
  [
    new RegExp(String.raw`\b\d{1,2}\s+de\s+(?:${MONTHS})(?:\s+de\s+\d{4})?`, 'gi'),
    Placeholder.date,
  ],
  [/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, Placeholder.date],
  [/\bdia\s+\d{1,2}\b/gi, Placeholder.date],
  [/\b\d{1,2}(?::\d{2}|h\d{0,2})\b|\b\d{1,2}\s?horas?\b/gi, Placeholder.time],
];

/** A word with something before "@" and a dot after it; plain code keeps the matching linear. */
function maskEmails(text: string): string {
  return text.replace(/\S+/g, (token) => {
    const at = token.indexOf('@');
    const looksLikeEmail = at > 0 && token.indexOf('.', at + 1) > at + 1;
    return looksLikeEmail ? Placeholder.email : token;
  });
}

/** Each part of a full name that is long enough to stand for the person ("Ana Souza" gives both). */
function nameParts(names: readonly string[]): string[] {
  const parts = names.flatMap((name) => [name.trim(), ...name.trim().split(/\s+/)]);
  const kept = parts.filter(
    (part) => part.length >= MIN_NAME_PART && !NAME_STOP_PARTS.has(part.toLowerCase()),
  );
  return [...new Set(kept)].sort((a, b) => b.length - a.length);
}

function namePattern(names: readonly string[]): RegExp | null {
  const parts = nameParts(names).map((part) => part.replaceAll(REGEX_SPECIAL, String.raw`\$&`));
  if (parts.length === 0) return null;
  return new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${parts.join('|')})(?![\p{L}\p{N}])`, 'giu');
}

/**
 * The text with names (the ones passed in) and personal data swapped for placeholders. `keep`
 * leaves some kinds as they are (H-72: the eval golden set keeps prices and times, which are the
 * clinic's facts, so the judge can tell a wrong price from a right one).
 */
export function anonymize(
  text: string,
  knownNames: readonly string[] = [],
  keep: readonly Placeholder[] = [],
): string {
  const pattern = namePattern(knownNames);
  const named = pattern ? text.replace(pattern, Placeholder.name) : text;
  const masked = maskEmails(named);
  return PATTERNS.filter(([, placeholder]) => !keep.includes(placeholder)).reduce(
    (current, [regex, placeholder]) => current.replace(regex, placeholder),
    masked,
  );
}
