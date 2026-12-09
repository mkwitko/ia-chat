import type { ReplyRules } from './validate.ts';

// H-151 (FID-03 finding): "na quinta tenho às 9h e às 15h" passed the time check because the
// opening hours (or an earlier offer) hold 9h and 15h, while this turn's consultar_horarios
// returned 8h and 14h. Once the turn consulted, a time in a sentence that offers it ("tenho",
// "tem vaga", "disponível") must be one the tools returned. Free: the patient's own times, the
// client's appointments, a sentence that denies or speaks of the opening hours.

const CONSULT_TOOL = 'consultar_horarios';
const SENTENCE = /[^.!?\n]+/g;
const OFFER_WORD =
  /(?<!\p{L})(?:tenho|temos|há|tem|livres?|dispon[íi]ve(?:l|is)|vagas?|consigo)(?!\p{L})/iu;
const DENIAL = /(?<!\p{L})(?:não|nem|indispon[íi]vel|ocupad[oa])(?!\p{L})/iu;
const HOURS_WORD = /(?<!\p{L})(?:atend|funcion|abr|fech|expediente|intervalo|almoço)/iu;

/** Times this turn's consult backs; null when no consult returned times in the turn. */
export function consultedTimes(rules: ReplyRules): Set<string> | null {
  const { facts } = rules;
  if (!(facts.tools ?? []).includes(CONSULT_TOOL) || facts.times.length === 0) return null;
  return new Set([...facts.times, ...(rules.patientTimes ?? []), ...(rules.bookedTimes ?? [])]);
}

/** Whether the sentence around `index` offers the time as free. */
export function offersAt(text: string, index: number): boolean {
  const sentence = [...text.matchAll(SENTENCE)].find(
    (match) => match.index <= index && index < match.index + match[0].length,
  )?.[0];
  return (
    sentence !== undefined &&
    OFFER_WORD.test(sentence) &&
    !DENIAL.test(sentence) &&
    !HOURS_WORD.test(sentence)
  );
}
