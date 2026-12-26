import { firstName } from '../agenda/attended.ts';
import { normalizeAnswer } from '../satisfaction/satisfaction.ts';

// H-269 (owner, 26/12/2026): return invitations and review requests go only to clients who agreed.
// Asked once, after a visit; the answer is read by code, never by the model.

/** Asked this long after "Compareceu"; an attendance older than the lookback is never asked. */
export const CONSENT_ASK_DELAY_HOURS = 3;
export const CONSENT_ASK_LOOKBACK_DAYS = 3;
/** An answer counts only this long after the question went out. */
export const CONSENT_ANSWER_HOURS = 48;

export const CONSENT_BUTTONS = ['Pode avisar', 'Não, obrigado'] as const;
export const CONSENT_QUESTION =
  'Posso te avisar por aqui quando for hora de voltar e te pedir uma avaliação do atendimento?';
const CHANGE_OF_MIND = 'Se mudar de ideia depois, é só responder PARAR.';

/** Official channel: buttons carry the options. QR code: the options as digits. */
export function consentAskText(input: {
  contactName: string | null;
  businessName: string;
  buttons: boolean;
}): string {
  const name = input.contactName ? `, ${firstName(input.contactName)}` : '';
  const how = input.buttons ? '' : ' Responda 1 para sim ou 2 para não.';
  return `Oi${name}! Obrigado por vir ao ${input.businessName}. ${CONSENT_QUESTION}${how} ${CHANGE_OF_MIND}`;
}

const YES = new Set(['pode avisar', 'pode', 'pode sim', 'sim', 'sim pode', 'claro', '1']);
const NO = new Set(['nao obrigado', 'nao obrigada', 'nao', 'prefiro que nao', '2']);

/** True or false for a plain yes or no; null when the message says anything else. */
export function readConsentAnswer(text: string): boolean | null {
  const said = normalizeAnswer(text);
  if (YES.has(said)) return true;
  return NO.has(said) ? false : null;
}
