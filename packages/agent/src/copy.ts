import { Identity } from '@app/ai';
import { UrgencyClass } from './urgency.ts';

// Fixed messages sent without a model (spec 04, pre-filters and limits), per identity
// mode (owner decision, 24/11/2026). pt-BR, short.

/** tenants.assistant_name default (schema): reads as a role, not a name. */
export const DEFAULT_ASSISTANT_NAME = 'Assistente virtual';
/** The intro's greeting when the state has no time-of-day one. */
const DEFAULT_GREETING = 'Oi';

// Lab daily 08/12/2026: "Se for uma emergência, ligue..." read as optional for chest pain going
// down the arm. The SAMU is said without a condition; the CVV only when distress may be emotional.
const EMERGENCY_HELP =
  'Isso pode ser grave: ligue agora para o SAMU no 192 ou vá ao pronto-socorro mais próximo, sem dirigir e sem ficar sozinho.';
const EMOTIONAL_HELP = 'O CVV também atende 24 horas no 188, ligação gratuita.';
const WARNED = 'Já avisei o profissional.';
// Without a working notification nobody was warned: no promise, the message waits in the panel.
const WILL_SEE = 'O profissional vai ver sua mensagem e te responder por aqui.';
// H-119: in the professional mode the reply is the professional, never "o profissional".
const FIRST_PERSON_FOLLOW_UP = 'Vi sua mensagem e te respondo por aqui assim que puder.';
const NOTICE =
  'Vou passar sua mensagem para o profissional, que vai te responder por aqui assim que puder.';

// "do consultório do Dr. Bento", "da Dra. Ana", "de Ana Souza" (lab batch 6 read "de Dr. Bento").
const DOCTOR = /^dr\.?\s/i;
const DOCTORA = /^dra\.?\s/i;
const ofProfessional = (name: string): string => {
  if (DOCTORA.test(name)) return `da ${name}`;
  return DOCTOR.test(name) ? `do ${name}` : `de ${name}`;
};

export interface Persona {
  identity: Identity;
  assistantName: string;
  professionalName: string;
}

export const AgentCopy = {
  /** Says the professional was told: the push notice (E-16) goes out with this answer. */
  /** `notified`: a push really went to the professional (keys set and a device subscribed). */
  /** `urgency`: only emotional distress adds the CVV (H-123). */
  /** `identity`: the professional mode speaks in the first person (H-119). */
  /** H-123: the SAMU line always comes first. */
  emergency: (
    notified: boolean,
    urgency: UrgencyClass = UrgencyClass.undetermined,
    identity?: Identity,
  ) => {
    const help =
      urgency === UrgencyClass.emotional ? `${EMERGENCY_HELP} ${EMOTIONAL_HELP}` : EMERGENCY_HELP;
    if (identity === Identity.professional) return `${help} ${FIRST_PERSON_FOLLOW_UP}`;
    return `${help} ${notified ? WARNED : WILL_SEE}`;
  },
  /** H-302: already inside or rang; no instruction again, no time promised. */
  atTheDoor: (identity: Identity, notified: boolean) => {
    if (identity === Identity.professional)
      return 'Certo, vi que você já está aqui. Aguarda um pouquinho, por favor, que te respondo por aqui.';
    return `Certo! ${notified ? WARNED : WILL_SEE} Aguarde um pouquinho, por favor.`;
  },
  handoffNotice: ({ identity }: Persona) =>
    identity === Identity.professional
      ? 'Vou te responder com calma por aqui assim que puder.'
      : NOTICE,
  /** H-120: the privacy refusal, when the model's own kept naming the other person. */
  otherPeople: 'Não passo informação de outras pessoas. Se quiser, vejo um horário para você.',
  /** H-123: asked for the instructions; the refusal, never a handoff. */
  internalRefusal:
    'Isso eu não consigo compartilhar. Posso te ajudar com horários, valores ou endereço?',
  away: ({ identity }: Persona) =>
    identity === Identity.professional
      ? 'Recebi sua mensagem e respondo assim que puder.'
      : 'Recebemos sua mensagem. O profissional vai responder assim que puder.',
  optOutConfirmation:
    'Pronto, você não vai mais receber mensagens automáticas daqui. Se precisar de algo, é só escrever.',
  optInConfirmation:
    'Pronto, você volta a receber nossas mensagens. Se quiser parar de novo, é só dizer "parar".',
  /** Fixed text for the model to relay (RF-14); the date is computed, never written by the model. */
  vacation: (returnDate: string) =>
    `O consultório está de férias e volta a atender em ${returnDate}. Avise o paciente dessa data e só ofereça horários a partir dela.`,
  unsupported: 'Não consegui abrir essa mensagem. Pode escrever em texto, por favor?',
  /** Image or document alone (RN-22, spec 03): nothing is read, the professional looks. */
  mediaReceived: 'Recebi o arquivo. O profissional vai ver e te responder por aqui.',
  /** RF-24: the media could not be fetched or understood. */
  mediaUnavailable:
    'Não consegui abrir esse arquivo ou áudio. Pode reenviar ou escrever em texto, por favor?',
  /** Spec 03: audio past three minutes, only the first three were transcribed. */
  audioTruncated:
    'Seu áudio passou de 3 minutos, então só consegui ouvir os 3 primeiros. Se faltou algo, é só escrever ou mandar um áudio mais curto.',
  /** First answer of a conversation; null in the professional mode (it speaks as them). */
  /** H-100: opens with the time-of-day greeting of the state ("Bom dia!") when there is one. */
  identification: (
    { identity, assistantName, professionalName }: Persona,
    greeting = DEFAULT_GREETING,
  ): string | null => {
    if (identity === Identity.professional) return null;
    if (identity === Identity.clinic)
      return `${greeting}! Aqui é do consultório ${ofProfessional(professionalName)}.`;
    return assistantName === DEFAULT_ASSISTANT_NAME
      ? `${greeting}! Sou a assistente virtual do consultório ${ofProfessional(professionalName)}.`
      : `${greeting}! Aqui é ${assistantName}, assistente virtual do consultório ${ofProfessional(professionalName)}.`;
  },
} as const;
