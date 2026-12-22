// H-163 (owner, 09/12/2026): "quanto custa a primeira?" after the assistant listed two or more
// services points at any of them. The reply asks which one before it quotes a price; the check
// blocks a reply with a price when the person's message is such a reference. Word lists on the
// message, read as one boolean; "a primeira consulta" names a service and is no reference.

/** What the validation needs of the conversation's last turn (never logged). */
export interface LastExchange {
  /** The assistant's last reply: the list the person is pointing at. */
  assistant: string;
  /** What the person wrote after it. */
  patient: string;
  /** What the person wrote before that reply (a clarification may have been asked). */
  before: string;
  /** The catalog's service names. */
  services: readonly string[];
}

const MARKS = /\p{M}/gu;
const NOT_WORD = /[^\p{L}\p{N}\s]/gu;
const SPACES = /\s+/g;
const MIN_WORD = 5;
const MIN_LISTED = 2;

export const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(MARKS, '')
    .toLowerCase()
    .replace(NOT_WORD, ' ')
    .replace(SPACES, ' ');

// "quanto", "qnto", "custa", "preço", "valor"; typos and audio transcripts included.
const ASKS_PRICE = /\b(?:q(?:ua)?nt[ao]s?|qt[ao]s?|cust[ao]s?|preco|valor|cobra)\b/;
// "primeira", "primera", "segunda", "essa", "a outra", "a mais cara", "a de cima".
const ORDINAL = 'prim[ei]*r[ao]s?|segund[ao]s?|terceir[ao]s?|ultim[ao]s?';
const REFERENCE = new RegExp(
  `\\b(?:${ORDINAL}|d?ess[ae]s?|d?aquel[ae]s?|outr[ao]s?|mais (?:cara|barat[ao]|em conta)|de cima|de baixo)\\b`,
);
// "a primeira consulta", "a segunda sessão": the ordinal is part of a service's name.
const NAMED = new RegExp(`\\b(?:${ORDINAL}) (?:consulta|sessao|vez|avaliacao|visita)\\b`, 'g');
const ORDINAL_WORD = new RegExp(`^(?:${ORDINAL})$`);

const isReference = (text: string): boolean => {
  const said = plain(text).replace(NAMED, ' ');
  return ASKS_PRICE.test(said) && REFERENCE.test(said);
};

/** Words only one service's name has: they tell which service a text talks about. */
function ownWords(services: readonly string[]): string[][] {
  const words = services.map((name) =>
    plain(name)
      .split(' ')
      .filter((word) => word.length >= MIN_WORD && !ORDINAL_WORD.test(word)),
  );
  return words.map((own, index) =>
    own.filter((word) => !words.some((other, at) => at !== index && other.includes(word))),
  );
}

const mentions = (text: string, words: readonly string[]): boolean => {
  const said = plain(text);
  return words.some((word) => said.includes(word));
};

/** True when the person points at "a primeira" (or similar) and the last reply listed several. */
export function ambiguousPriceReference({ assistant, patient, before, services }: LastExchange) {
  if (!isReference(patient) || isReference(before)) return false;
  const own = ownWords(services);
  if (own.some((words) => mentions(patient, words))) return false;
  return own.filter((words) => mentions(assistant, words)).length >= MIN_LISTED;
}

// H-179 (live run of 09/12, fidelidade-c): "quais atendimentos vocês fazem?" was answered with every
// service and its price. The assistant never brings the price up (spec 01): a reply with an amount
// needs the person to have talked about money somewhere in the conversation.
const MONEY_TALK = new RegExp(
  `\\b(?:${[
    // H-231: "qtos", "quantos", "qnta" too ("Está qtos a consulta?" was refused, pilot 22/12).
    'q(?:ua)?nt[ao]s?',
    'qt[ao]s?',
    'cust[ao]s?',
    'precos?',
    'valor(?:es)?',
    'cobra\\w*',
    'pag(?:ar|amento|o)',
    'desconto',
    'promocao',
    'pacote',
    'orcamento',
    'tabela',
    'reais',
    'pix',
    'cartao',
    // H-193: "é muito caro?", "tem convênio?", "aceita plano?" talk about money without a price word.
    'caros?',
    '(?:muito|mais|bem|meio|e|eh|ta|esta) caras?',
    'barat[ao]s?',
    'em conta',
    'conveni\\w*',
    'planos?',
    'gratis',
    'gratuit[ao]s?',
    'parcel\\w*',
  ].join('|')})\\b`,
);
const CURRENCY = /r\$/i;

/** True when the person's words (the whole conversation) touch on price or payment. */
export const talksAboutMoney = (patientText: string): boolean =>
  CURRENCY.test(patientText) || MONEY_TALK.test(plain(patientText));
