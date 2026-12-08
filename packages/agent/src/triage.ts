// Lab daily 08/12/2026 (sintoma, 2 of 3 runs): "dor no ciático faz 1 semana" and the reply still
// asked what bothers and since when. The triage question (CARE_RULES) is asked once and never after
// the person told it; the code reads that from the history and the state tells the model. Nothing
// is stored: a boolean for this turn's prompt only (the complaint stays in the message, CLAUDE.md).

// H-121: a quantity before the unit; "tem horário essa semana?" asks for a slot, not since when.
const QUANTITY = String.raw`(?:\d+|um|uma|uns|umas|dois|duas|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|alguns|algumas|v[áa]ri[oa]s|muit[oa]s|pouc[oa]s)`;
const UNIT = String.raw`(?:dia|semana|m[êe]s|mese|ano|hora)s?`;
/** "faz 1 semana", "há três dias", "há meses", "desde ontem", "semana passada": since when. */
const SINCE_WHEN = [
  new RegExp(
    String.raw`(?<!\p{L})(?:faz|h[áa]|tem)\s+(?:(?:mais de|quase)\s+)?${QUANTITY}\s+${UNIT}(?!\p{L})`,
    'iu',
  ),
  /(?<!\p{L})(?:faz|h[áa])\s+(?:dias|semanas|meses|anos)(?!\p{L})/iu,
  /\bdesde (?:ontem|anteontem|cedo|hoje|domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado)/iu,
  /\b(?:semana|m[êe]s|ano) passad[oa]\b/iu,
];
/** A reply that already asked the triage question. */
const TRIAGE_QUESTION = /(?:h[áa]|faz) quanto tempo/iu;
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
