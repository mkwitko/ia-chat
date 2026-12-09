import type { ToolFacts } from './facts.ts';

// H-178 (live run of 09/12, cancelamento-no-prazo): the model did the date math itself, said
// "menos de 24 horas de antecedência" about an appointment days away and handed the patient to
// the professional. The listing computes the deadline; a reply that says otherwise is blocked.

const MARKS = /\p{M}/gu;
const SENTENCE = /[^.!?\n]+/g;
const NEGATION = /\b(?:nao|nem|sem)\b/;
// "menos de 24 horas de antecedencia", "fora do prazo", "o prazo ja passou".
const SAYS_LATE =
  /\bmenos de \d+ ?(?:h|horas?)\b|\bfora do prazo\b|\bprazo (?:minimo )?(?:ja )?(?:passou|esgotou|venceu)\b/;
const SAYS_ON_TIME = /\bdentro do prazo\b/;

const plain = (text: string): string => text.normalize('NFD').replace(MARKS, '').toLowerCase();

const said = (text: string, pattern: RegExp): boolean =>
  (plain(text).match(SENTENCE) ?? []).some(
    (sentence) => pattern.test(sentence) && !NEGATION.test(sentence),
  );

/** True when the reply states the deadline the opposite way from what every listing said. */
export function wrongDeadline(text: string, { cancelWithin = [] }: ToolFacts): boolean {
  if (cancelWithin.length === 0) return false;
  if (cancelWithin.every(Boolean)) return said(text, SAYS_LATE);
  return !cancelWithin.some(Boolean) && said(text, SAYS_ON_TIME);
}
