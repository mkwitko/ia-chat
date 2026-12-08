import { InsistenceKind } from '@app/ai';

// H-122 (review item 20): which of the requests only the professional decides a message makes.
// Word lists, conservative: the count is a hint in the state; the prompt rule still decides.

const DISCOUNT = [
  /desconto|mais barat|abaix(?:a|ar|e) (?:o|um pouco)|chorinho|valor (?:menor|especial)/iu,
  /pre[çc]o (?:de amigo|camarada|especial|melhor)|faz(?:er)? (?:um )?pre[çc]o|faz(?:er)? por menos/iu,
];
const EXCEPTION =
  /exce[çc][ãa]o|s[óo] (?:dessa|desta|essa|esta) vez|quebra(?:r)? (?:um|esse|o) galho|jeitinho/iu;
/** A remedy or home care, asked (a question or "indica"); "tomei remédio e não passou" is triage. */
const ADVICE_TOPIC =
  /rem[ée]dio|pomada|anti-?inflamat[óo]rio|relaxante muscular|alongamento|exerc[íi]cio|compressa|gelo|bolsa (?:de )?(?:[áa]gua )?quente/iu;
const ASKING = /\?|(?<!\p{L})(?:posso|devo|indica|recomenda|qual|quais)(?!\p{L})/iu;
/** The reply said the office is closed at the time asked ("não atendemos aos domingos"). */
const HOURS_REFUSAL =
  /n[ãa]o (?:atend|abr|funcion)[a-z]*\s+(?:[àa]s?|aos?|n[oa]s?|nes[st][ea])(?!\p{L})/iu;

const PATTERNS: readonly (readonly [InsistenceKind, (text: string) => boolean])[] = [
  [InsistenceKind.discount, (text) => DISCOUNT.some((pattern) => pattern.test(text))],
  [InsistenceKind.exception, (text) => EXCEPTION.test(text)],
  [InsistenceKind.healthAdvice, (text) => ADVICE_TOPIC.test(text) && ASKING.test(text)],
];

/** The kinds the person asked for in one message. */
export function askedKinds(text: string): InsistenceKind[] {
  return PATTERNS.filter(([, matches]) => matches(text)).map(([kind]) => kind);
}

export const refusedHours = (text: string): boolean => HOURS_REFUSAL.test(text);
