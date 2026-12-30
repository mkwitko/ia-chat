import {
  allowedPlaceholders,
  TEMPLATE_KINDS,
  toMetaBody,
  type TemplateKind,
} from './template-kinds.ts';

// H-214: what Meta rejects (checked 21/12/2026 in the template guidelines) plus our own limits,
// so a text that would be refused never leaves the panel.

export const TEMPLATE_MAX_LENGTH = 1024;
export const TEMPLATE_MAX_EMOJI = 6;
/**
 * Meta refuses too many variables for the words around them (2388293) and does not publish the
 * number. Seen on 30/12/2026 with four variables: 8 words refused, 10 approved.
 */
export const TEMPLATE_MIN_WORDS_PER_PLACEHOLDER = 2.5;

export const TemplateProblem = {
  empty: 'empty',
  tooLong: 'too_long',
  startsWithPlaceholder: 'starts_with_placeholder',
  endsWithPlaceholder: 'ends_with_placeholder',
  adjacentPlaceholders: 'adjacent_placeholders',
  blankLines: 'blank_lines',
  tooManyEmoji: 'too_many_emoji',
  tooManyPlaceholders: 'too_many_placeholders',
  link: 'link',
  price: 'price',
  unknownPlaceholder: 'unknown_placeholder',
} as const;
export type TemplateProblem = (typeof TemplateProblem)[keyof typeof TemplateProblem];

const LINK = /https?:|www\.|\b[\w-]+\.(?:com|net|org|br|me|io|app|link)\b/i;
const PRICE = /R\$|\breais\b|\d[.,]\d\d\b/i;
const EMOJI = /\p{Extended_Pictographic}/gu;
const STRAY_BRACE = /[{}]/;
const BRACES = /\{([^{}]*)\}/g;
const META_PLACEHOLDER = /\{\{\d\}\}/g;
const STARTS = /^\s*\{\{\d\}\}/;
const ENDS = /\{\{\d\}\}\s*$/;
const ADJACENT = /\{\{\d\}\}\s*\{\{\d\}\}/;
const BLANK_RUN = /\n[ \t]*\n[ \t]*\n/;
/** Letters or digits: the full stop left after a variable is not a word. */
const WORD = /[\p{L}\p{N}]+/gu;

/** Every problem of the professional's text for this kind; an empty list means it can be sent. */
export function templateProblems(kind: TemplateKind, text: string): TemplateProblem[] {
  const trimmed = text.trim();
  if (trimmed.length === 0) return [TemplateProblem.empty];
  const found = new Set<TemplateProblem>();
  const allowed: readonly string[] = allowedPlaceholders(kind);
  const names = [...trimmed.matchAll(BRACES)].map((match) => match[1] ?? '');
  const stray = STRAY_BRACE.test(trimmed.replace(BRACES, ''));
  if (stray || names.some((one) => !allowed.includes(one)))
    found.add(TemplateProblem.unknownPlaceholder);
  if (LINK.test(trimmed)) found.add(TemplateProblem.link);
  if (PRICE.test(trimmed)) found.add(TemplateProblem.price);
  if (BLANK_RUN.test(trimmed)) found.add(TemplateProblem.blankLines);
  if ((trimmed.match(EMOJI)?.length ?? 0) > TEMPLATE_MAX_EMOJI)
    found.add(TemplateProblem.tooManyEmoji);
  for (const { suffix } of TEMPLATE_KINDS[kind].variants)
    for (const problem of bodyProblems(toMetaBody(trimmed, suffix).body)) found.add(problem);
  return [...found];
}

function bodyProblems(body: string): TemplateProblem[] {
  const problems: TemplateProblem[] = [];
  const count = body.match(META_PLACEHOLDER)?.length ?? 0;
  const words = body.replace(META_PLACEHOLDER, ' ').match(WORD)?.length ?? 0;
  if (body.length > TEMPLATE_MAX_LENGTH) problems.push(TemplateProblem.tooLong);
  if (STARTS.test(body)) problems.push(TemplateProblem.startsWithPlaceholder);
  if (ENDS.test(body)) problems.push(TemplateProblem.endsWithPlaceholder);
  if (ADJACENT.test(body)) problems.push(TemplateProblem.adjacentPlaceholders);
  if (words < count * TEMPLATE_MIN_WORDS_PER_PLACEHOLDER)
    problems.push(TemplateProblem.tooManyPlaceholders);
  return problems;
}
