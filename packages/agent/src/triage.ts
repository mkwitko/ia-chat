// Lab daily 08/12/2026 (sintoma, 2 of 3 runs): "dor no ciático faz 1 semana" and the reply still
// asked what bothers and since when. The triage question (CARE_RULES) is asked once and never after
// the person told it; the code reads that from the messages and the state tells the model. H-122:
// only two booleans are stored per conversation (`conversation-signals.ts`); the complaint stays in
// the message (CLAUDE.md).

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
/**
 * H-122 (review item 11): "faz três dias que tento contato" is no answer; the time span counts
 * only beside a word about the body or how the person feels.
 */
const HEALTH_CONTEXT = [
  /(?<!\p{L})(?:dor|dores|d[óo]i|doendo|doer|incomod|trav|torc|machuc|les[ãa]o|tontura|formig|inch)/iu,
  /(?<!\p{L})(?:enxaqueca|h[ée]rnia|ci[áa]tic|coluna|costas|pesco[çc]o|lombar|joelho|ombro)/iu,
  /(?<!\p{L})(?:quadril|sinto|sentindo|piorou|sintoma|crise)/iu,
];
/** A reply that already asked the triage question. */
const TRIAGE_QUESTION = /(?:h[áa]|faz) quanto tempo/iu;
const USER = 'user';
const ASSISTANT = 'assistant';

interface Said {
  role: string;
  content: unknown;
}

/** The person said since when something about their body started. */
export const triageAnswered = (text: string): boolean =>
  HEALTH_CONTEXT.some((pattern) => pattern.test(text)) &&
  SINCE_WHEN.some((pattern) => pattern.test(text));

/** A reply asked the triage question. */
export const triageAsked = (text: string): boolean => TRIAGE_QUESTION.test(text);

/** From the history alone (the simulator, which has no conversation row). */
export function triageDone(history: readonly Said[]): boolean {
  return history.some(({ role, content }) => {
    const text = JSON.stringify(content);
    if (role === USER) return triageAnswered(text);
    return role === ASSISTANT && triageAsked(text);
  });
}
