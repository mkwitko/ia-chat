import { backed, type FoundClaim } from './claims.ts';
import type { ToolFacts } from './facts.ts';
import { Violation } from './violations.ts';

// H-201 (free Gemini run, 11/12/2026): "O Dr. Rafael responde esse pedido por aqui" after "quero
// falar com o profissional", with control still `ai`: the handoff was said, never made.

/** Tools that pass the conversation to the professional. */
const HANDOFF_TOOLS = new Set(['transferir_para_humano', 'registrar_duvida_sem_resposta']);
const WHO = String.raw`(?:profissional|dra?|doutora?|atendente|equipe|respons[áa]vel|humano)`;
const PASS_VERB = String.raw`(?:passar|transferir|encaminhar|repassar|passei|transferi|encaminhei|repassei)`;
const ANSWER_VERB = String.raw`(?:responde|responder[áa]|vai\s+(?:te\s+)?(?:responder|assumir|retornar)|assume|retorna)`;
const CLAIMS = [
  // "vou passar sua mensagem para o profissional", "encaminhei para o Dr. Rafael"
  new RegExp(
    String.raw`(?<!\p{L})${PASS_VERB}(?!\p{L})[^.!?\n]{0,60}(?<!\p{L})${WHO}(?!\p{L})`,
    'iu',
  ),
  // "o Dr. Rafael responde esse pedido por aqui"
  new RegExp(
    String.raw`(?<!\p{L})${WHO}(?!\p{L})[^.!?\n]{0,30}(?<!\p{L})${ANSWER_VERB}(?!\p{L})`,
    'iu',
  ),
];
// An offer, a condition or a denial promises nothing: "posso passar", "se quiser", "não vou".
const NOT_A_PROMISE =
  /(?<!\p{L})(?:posso|quer|quiser|queira|gostaria|prefere|deseja|se|caso|não|nem)(?!\p{L})/iu;
const SENTENCES = /[^.!?\n]+/g;
const TITLE_DOT = /(?<!\p{L})(dra?)\./giu;

const promisesHandoff = (text: string): boolean =>
  (text.replace(TITLE_DOT, '$1').match(SENTENCES) ?? []).some(
    (part) => !NOT_A_PROMISE.test(part) && CLAIMS.some((claim) => claim.test(part)),
  );

/** A handoff said as done or promised: only a handoff tool of this turn backs it. */
export function handoffClaims(text: string, facts: ToolFacts): FoundClaim[] {
  if (!promisesHandoff(text)) return [];
  const ran = (facts.tried ?? facts.tools ?? []).some((tool) => HANDOFF_TOOLS.has(tool));
  return [backed(Violation.unbackedHandoff, '', ran)];
}
