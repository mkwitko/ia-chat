// Lab daily 08/12/2026 (sintoma, 2 of 3 runs): "dor no ciático faz 1 semana" and the reply still
// asked what bothers and since when. The triage question (CARE_RULES) is asked once and never after
// the person told it; the code reads that from the history and the state tells the model. Nothing
// is stored: a boolean for this turn's prompt only (the complaint stays in the message, CLAUDE.md).

/** "faz 1 semana", "há três dias", "desde ontem", "semana passada": the person said since when. */
const SINCE_WHEN = [
  /\b(?:faz|h[áa]|tem) (?:\S+ ){0,2}(?:dia|semana|m[êe]s|mese|ano|hora)s?\b/iu,
  /\bdesde (?:ontem|anteontem|cedo|hoje|domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado)/iu,
  /\b(?:semana|m[êe]s|ano) passad[oa]\b/iu,
];
/** A reply that already asked the triage question. */
const TRIAGE_QUESTION = /h[áa] quanto tempo/iu;
const USER = 'user';
const ASSISTANT = 'assistant';

interface Said {
  role: string;
  content: unknown;
}

export function triageDone(history: readonly Said[]): boolean {
  return history.some(({ role, content }) => {
    const text = JSON.stringify(content);
    if (role === USER) return SINCE_WHEN.some((pattern) => pattern.test(text));
    return role === ASSISTANT && TRIAGE_QUESTION.test(text);
  });
}
