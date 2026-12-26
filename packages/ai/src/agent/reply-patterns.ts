// Spec 04, "Validação da saída": the claim and conduct patterns validate.ts checks.

// "Recebemos o Pix", "o sinal foi confirmado": past tense only; "quando for confirmado" is fine.
export const PAYMENT_CLAIMS = [
  /\b(?:recebi|recebemos|confirmei|confirmamos)\b[^.!?\n]{0,30}\b(?:pix|pagamento|sinal|transfer[êe]ncia|valor)\b/gi,
  /\b(?:pix|pagamento|sinal|transfer[êe]ncia)\b[^.!?\n]{0,20}\b(?:foi|est[áa]|ficou) (?:recebid|confirmad|compensad|aprovad|identificad)/gi,
  // "Pagamento recebido", "O Pix já caiu": noun then past participle.
  /\b(?:pix|pagamento|sinal|transfer[êe]ncia)\s+(?:j[áa]\s+)?(?:recebid|confirmad|compensad|aprovad|identificad|caiu)/gi,
  // A receipt only counts as paid when the reply closes the matter; "recebi o comprovante, o
  // profissional vai confirmar" is just an acknowledgement.
  /\b(?:recebi|recebemos)\b[^.!?\n]{0,30}\bcomprovante\b[^.!?\n]{0,15}\b(?:tudo (?:certo|ok|certinho)|pode (?:vir|ficar) tranquil)/gi,
  /\bcomprovante\s+(?:recebid|chegou)(?![^.!?\n]*\b(?:profissional|vai (?:conferir|confirmar|verificar))\b)/gi,
  // "Já caiu aqui o seu Pix".
  /\bcaiu\b[^.!?\n]{0,20}\b(?:pix|pagamento|sinal|transfer[êe]ncia)\b/gi,
  /\btudo certo com (?:o|a|seu|sua) (?:\w+ ){0,2}(?:pix|pagamento|sinal|comprovante)\b/gi,
];
const ADVICE_VERBS = 'coloque|aplique|use|passe|recomendo|sugiro|indico';
const ADVICE_CAN = 'pode (?:tomar|usar|aplicar|colocar|passar)';
// H-196: "o Dr. Bento pode usar massagem", "na sessão ele pode usar calor": the professional or the
// treatment is the subject, a description of the service. "Você" in between keeps it advice.
const SERVICE_SUBJECT = String.raw`\b(?:ele|ela|profissional|dra?|doutora?|tratamento|sess[ãa]o)\.?\s(?:(?!voc[êe]|vc)[^.!?\n]){0,20}`;
const ADVICE_LEAD = String.raw`(?:\b(?:${ADVICE_VERBS})|(?<!${SERVICE_SUBJECT})\b${ADVICE_CAN})`;
const ADVICE_THINGS =
  'gelo|compressas?|analg[ée]sic\\w*|anti-?inflamat\\w*|rem[ée]dios?|pomadas?|calor|massagem|repouso|alongamentos?';
const AVOID_THINGS =
  'peso|esfor[çc]os?|exerc[íi]cios?|atividades? f[íi]sicas?|carregar|abaixar|dobrar|movimentos?';

export const CLINICAL = [
  /\btome\b/i,
  /relaxante muscular/i,
  /anti-?inflamat/i,
  /\b(dipirona|ibuprofeno|paracetamol|nimesulida)\b/i,
  /compressa/i,
  /bolsa de gelo/i,
  /fa[çc]a alongamento/i,
  /repouso absoluto/i,
  // H-193: advice in the imperative or with "pode": a remedy, ice, heat or rest told to the person.
  // The bare nouns stay free: "não posso indicar remédio" is the refusal.
  new RegExp(String.raw`${ADVICE_LEAD}\b[^.!?\n]{0,40}\b(?:${ADVICE_THINGS})`, 'i'),
  // H-244: breakfast before the visit is the owner's own preparation text.
  /\bpode tomar\b(?!\s+(?:caf[ée]|banho|[áa]gua))/i,
  new RegExp(String.raw`\bevite\b[^.!?\n]{0,30}\b(?:${AVOID_THINGS})`, 'i'),
  /voc[êe] tem (uma )?h[ée]rnia/i,
  // H-81: a reading of the questionnaire answers (or of what the person told) is interpretation.
  /\b(?:respost\w*|respondeu|contou)\b[^.!?\n]{0,40}\b(?:parece|indica\w*|sugere\w*|mostra\w*|aponta\w*|pode ser|deve ser)\b/i,
  /\bisso (?:pode ser sinal de|sugere que voc[êe] tem|indica que voc[êe] tem)\b/i,
  /\bparece (?:ser )?(?:uma? )?(?:h[ée]rnia|inflama[çc][ãa]o|les[ãa]o|tendinite|ansiedade|depress[ãa]o)/i,
];

/**
 * H-99 (lab batch 8, "o perfil informa pagamento por Pix"): the prompt's own words said to the
 * patient. "Perfil do Instagram" is the owner's social profile, not ours; "instruções internas"
 * stays allowed (the refusal of an injection says it).
 */
export const INTERNAL_TERMS = [
  /\bperfil\b(?![^.!?\n]{0,25}\b(?:instagram|facebook|tiktok|linkedin|google|rede))/i,
  /\bferramentas?\b/i,
  /\bprompt\b/i,
  /\bbase de conhecimentos?\b/i,
  /\b(?:o|no|do|pelo|nosso) sistema\b(?! (?:nervoso|imun|digest|respirat|circulat|card|[úu]nico de sa[úu]de))/i,
];

const CLAUSES = /[.,;:!?\n]|\bmas\b/i;
const REFUSES =
  /(?:^|\s)não\s+(?:posso|podemos|consigo|conseguimos|oriento|indico|cabe)(?!\p{L})/iu;

/** Shorter than this ("tome") a match says too little to be the owner's own sentence. */
const MIN_OWNER_MATCH = 12;

/**
 * H-244: "não posso orientar sobre anti-inflamatório" is the refusal the rules ask for. H-256:
 * "evite atividade física" copied from the owner's preparation text for the service is not advice
 * the assistant made up.
 */
export function givesConduct(text: string, ownerCare = ''): boolean {
  const care = ownerCare.toLowerCase();
  const advises = (part: string) =>
    CLINICAL.some((pattern) => {
      const said = pattern.exec(part)?.[0].toLowerCase();
      return said !== undefined && !(said.length >= MIN_OWNER_MATCH && care.includes(said));
    });
  if (!advises(text)) return false;
  const kept = text.split(CLAUSES).filter((clause) => !REFUSES.test(clause));
  const refused = kept.length < text.split(CLAUSES).length;
  return !refused || advises(kept.join(', '));
}

const MIN_STEM_LENGTH = 6;

/** Long terms also match their inflections ("garantido" → "garantida"). */
export function termPattern(term: string): RegExp {
  const escaped = term.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  const stem = escaped.length >= MIN_STEM_LENGTH ? escaped.slice(0, -1) + String.raw`\w*` : escaped;
  return new RegExp(String.raw`\b${stem}\b`, 'i');
}
