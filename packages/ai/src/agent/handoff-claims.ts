import { backed, type FoundClaim } from './claims.ts';
import type { ToolFacts } from './facts.ts';
import { Violation } from './violations.ts';

// H-201 (free Gemini run, 11/12/2026): "O Dr. Rafael responde esse pedido por aqui" after "quero
// falar com o profissional", with control still `ai`: the handoff was said, never made.

/** Tools that pass the conversation to the professional. */
const HANDOFF_TOOLS = new Set(['transferir_para_humano', 'registrar_duvida_sem_resposta']);
const WHO = String.raw`(?:profissional|dra?|doutora?|atendente|equipe|respons[áa]vel|humano)`;
const PASS_VERB = String.raw`(?:passar|transferir|encaminhar|repassar|passei|transferi|encaminhei|repassei)`;
const ANSWER_VERB = String.raw`(?:responde|responder[áa]|(?:vai|ir[áa])\s+(?:te\s+)?(?:responder|assumir|retornar|entrar\s+em\s+contato)|entrar[áa]\s+em\s+contato|assume|retorna)`;
// H-202: "vou registrar sua dúvida", "vou avisar o Dr. Rafael": the thing handed over, no WHO needed.
const HAND_VERB = String.raw`(?:passar|encaminhar|transferir|repassar|registrar|avisar)`;
const HANDED = String.raw`(?:conversa|mensagem|d[úu]vida|pedido)`;
const CLAIMS = [
  // "vou passar sua mensagem para o profissional", "encaminhei para o Dr. Rafael"
  new RegExp(
    String.raw`(?<!\p{L})${PASS_VERB}(?!\p{L})[^.!?\n]{0,60}(?<!\p{L})${WHO}(?!\p{L})`,
    'iu',
  ),
  // "vou passar a sua conversa agora", "vou registrar sua dúvida"
  new RegExp(
    String.raw`(?<!\p{L})vou\s+${HAND_VERB}(?!\p{L})[^.!?\n]{0,40}(?<!\p{L})${HANDED}(?!\p{L})`,
    'iu',
  ),
  // "ele vai te responder", "ela irá entrar em contato"
  /(?<!\p{L})(?:ele|ela)\s+(?:vai|ir[áa])\s+(?:te\s+)?(?:responder|retornar|entrar\s+em\s+contato)/iu,
  // H-294, answering as the professional: "sobre isso, te respondo com calma por aqui"
  /(?<!\p{L})te\s+(?:respondo|responder)(?!\p{L})[^.!?\n]{0,20}(?<!\p{L})(?:com\s+calma|depois|mais\s+tarde|assim\s+que)(?!\p{L})/iu,
  // H-311: "ele vê sua mensagem e responde por aqui"; not "me responde por aqui"
  /(?<!\p{L})(?<!(?:me|você|só)\s)(?:responde|responder[áa])\s+por\s+aqui(?!\p{L})/iu,
  // H-311, as the professional: "vou ver e te respondo por aqui"; not "pergunta que te respondo"
  /(?:^|,)\s*(?:já\s+)?te\s+(?:respondo|falo|retorno|aviso)\s+por\s+aqui(?!\p{L})/iu,
  // "o Dr. Rafael responde esse pedido por aqui"
  new RegExp(
    String.raw`(?<!\p{L})${WHO}(?!\p{L})[^.!?\n]{0,30}(?<!\p{L})${ANSWER_VERB}(?!\p{L})`,
    'iu',
  ),
];
// An offer, a condition or a denial promises nothing: "posso passar", "se quiser", "não vou".
const NOT_A_PROMISE =
  /(?<!\p{L})(?:posso|quer|quiser|queira|gostaria|prefere|deseja|se|caso|não|nem)(?!\p{L})/iu;
// " e " splits too: "não fica reservado e vou passar" denies one clause, promises the other.
// A question asks, it promises nothing: "você já costuma passar pelo Dr. Rafael?".
const SENTENCES = /[^.!?\n]+[.!?]?/g;
const QUESTION = '?';
const CLAUSE_AND = / e /;
const TITLE_DOT = /(?<!\p{L})(dra?)\./giu;

const promisesHandoff = (text: string): boolean =>
  (text.replace(TITLE_DOT, '$1').match(SENTENCES) ?? [])
    .filter((sentence) => !sentence.trimEnd().endsWith(QUESTION))
    .flatMap((part) => part.split(CLAUSE_AND))
    .some((part) => !NOT_A_PROMISE.test(part) && CLAIMS.some((claim) => claim.test(part)));

/** A handoff said as done or promised: only a handoff tool of this turn backs it. */
export function handoffClaims(text: string, facts: ToolFacts): FoundClaim[] {
  if (!promisesHandoff(text)) return [];
  const ran = (facts.tried ?? facts.tools ?? []).some((tool) => HANDOFF_TOOLS.has(tool));
  return [backed(Violation.unbackedHandoff, '', ran)];
}
