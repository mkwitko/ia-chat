import { Identity } from '@app/ai';
import { firstName } from '@app/core';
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

/** H-302: where somebody who has just arrived is. */
export const DoorPlace = { inside: 'inside', entrance: 'entrance', lost: 'lost' } as const;
export type DoorPlace = (typeof DoorPlace)[keyof typeof DoorPlace];

interface AtTheDoor {
  identity: Identity;
  place: DoorPlace;
  name: string;
  /** The registered way in, said again only to who did not find it. */
  arrival: string | undefined;
  notified: boolean;
}

const WAIT: Readonly<Record<DoorPlace, string>> = {
  [DoorPlace.inside]: 'Pode aguardar aí dentro, perto da entrada.',
  [DoorPlace.entrance]: 'Aguarde aí na entrada, por favor.',
  [DoorPlace.lost]: 'Aguarde em frente ao endereço, por favor.',
};
const sentence = (text: string): string => (/[.!]$/.test(text) ? text : `${text}.`);
const TITLE = /^dra?\.?\s/i;

/** The professional mode never names itself, and promises no time (H-119). */
function whoComes({ identity, name, notified }: AtTheDoor): string {
  if (identity === Identity.professional) return 'Assim que eu puder, te atendo.';
  const who = firstName(name.replace(TITLE, ''));
  return notified
    ? `Vou avisar ${who} agora que você está aqui.`
    : `${who} vai ver sua mensagem e te responder por aqui.`;
}

const CENTS = 100;
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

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
  /** H-302: what to do now and who comes, in the chosen voice; never claims anybody saw it. */
  atTheDoor: (door: AtTheDoor) => {
    const arrival = door.place === DoorPlace.lost ? door.arrival?.trim() : undefined;
    const howTo = arrival ? `Para entrar: ${sentence(arrival)} ` : '';
    return `Certo! ${howTo}${WAIT[door.place]} ${whoComes(door)}`;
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
  /** H-310: too late to cancel and no other time wanted: who decides, and nothing promised. */
  lateCancel: ({ identity }: Persona) =>
    identity === Identity.professional
      ? 'Entendi. O prazo para cancelar já passou, então vou ver isso com calma e te respondo por aqui.'
      : 'Entendi. O prazo para cancelar já passou, então o profissional vai ver o seu pedido e responder por aqui.',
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
  mediaReceived:
    'Recebi o arquivo e deixei aqui na conversa para o profissional ver. Se precisar de mais alguma coisa, é só me escrever.',
  /** H-309: says what was read, never that the money arrived. */
  receiptReceived: (
    { identity }: Persona,
    receipt?: { amountCents: number; paidOn: string | null },
  ) => {
    const value = receipt ? ` de ${BRL.format(receipt.amountCents / CENTS)}` : '';
    const [, month, day] = receipt?.paidOn?.split('-') ?? [];
    const date = month && day ? `, do dia ${day}/${month}` : '';
    const who = identity === Identity.professional ? 'Vou conferir' : 'O profissional vai conferir';
    return `Recebi o comprovante${value}${date}. ${who}, e se faltar algo a gente se fala por aqui.`;
  },
  /** H-309: the kind only; nobody comments on what an exam says. */
  examReceived: (booked: boolean) =>
    `Recebi, fica guardado aqui na conversa para o atendimento.${booked ? '' : ' Se quiser marcar um horário, me diz o melhor dia para você.'}`,
  documentReceived: 'Recebi o documento. Se precisar de mais alguma coisa, é só me escrever.',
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
