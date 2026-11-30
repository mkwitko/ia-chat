import { formatBrl } from './money.ts';

// The hero's WhatsApp thread (founder/landing-copy.md, section 2). Only the service and the price
// are the pilot's real ones (owner authorization, 26/11/2026, founder/piloto.md); the patient,
// the words and the times are made up. Thursday 16:00 falls inside the pilot's real hours.

export const PILOT_SERVICE = {
  name: 'Primeira consulta',
  detail: 'quiropraxia ou acupuntura',
  minutes: 60,
  priceCents: 25_000,
} as const;

/** The pilot's real packages (owner, 30/11/2026). */
export const PILOT_PACKAGES = [
  { sessions: 4, priceCents: 80_000 },
  { sessions: 10, priceCents: 180_000 },
] as const;

export const ChatAuthor = { patient: 'patient', assistant: 'assistant' } as const;
export type ChatAuthor = (typeof ChatAuthor)[keyof typeof ChatAuthor];

export interface ChatMessage {
  author: ChatAuthor;
  time: string;
  text: string;
}

const PATIENT = 'Marina';
const S = PILOT_SERVICE;

export const HERO_CHAT: readonly ChatMessage[] = [
  { author: ChatAuthor.patient, time: '21:14', text: 'Oi! Quanto custa a primeira consulta?' },
  {
    author: ChatAuthor.assistant,
    time: '21:14',
    text: `Oi, ${PATIENT}! A ${S.name.toLowerCase()} (${S.detail}) dura ${String(S.minutes)} min e custa ${formatBrl(S.priceCents)}.`,
  },
  { author: ChatAuthor.patient, time: '21:15', text: 'Tem horário na quinta?' },
  {
    author: ChatAuthor.assistant,
    time: '21:15',
    text: 'Quinta tenho 9:00 ou 16:00. Qual prefere?',
  },
  { author: ChatAuthor.patient, time: '21:15', text: '16h, por favor' },
  {
    author: ChatAuthor.assistant,
    time: '21:15',
    text: 'Marcado: quinta, 16:00. Te lembro um dia antes e 2 horas antes.',
  },
];

export const HERO_BOOKING = {
  when: 'qui., 16:00–17:00',
  service: S.name,
  patient: PATIENT,
} as const;
