import { DEMO_SERVICE } from './hero-chat-fixtures.ts';
import { formatBrlShort } from './money.ts';

// "Uma semana no seu negócio" on the landing: four real moments, each with what the patient sends,
// what the assistant answers and what the professional sees in the panel. Customers and words are
// made up. Every capability shown is live today.

export const PatientKind = { text: 'text', audio: 'audio', photo: 'photo' } as const;
export type PatientKind = (typeof PatientKind)[keyof typeof PatientKind];

export const PanelTone = { assistant: 'assistant', action: 'action', danger: 'danger' } as const;
export type PanelTone = (typeof PanelTone)[keyof typeof PanelTone];

export interface WeekMoment {
  day: string;
  time: string;
  title: string;
  does: string;
  patient: { kind: PatientKind; text: string };
  assistant: string;
  /** The panel line the professional sees: a screen, who, what, and a badge or a button. */
  panel: { screen: string; who: string; what: string; tone: PanelTone; label: string };
}

const CONVERSATIONS_SCREEN = 'Painel · Conversas';
const AGENDA_SCREEN = 'Google Agenda';
const BY_ASSISTANT = 'Pelo assistente';
const PRICE = formatBrlShort(DEMO_SERVICE.priceCents);

export const WEEK_MOMENTS: readonly WeekMoment[] = [
  {
    day: 'Segunda',
    time: '21:40',
    title: 'Áudio depois do expediente.',
    does: 'O assistente entende o áudio e responde com o preço do seu cadastro.',
    patient: { kind: PatientKind.audio, text: '0:12' },
    assistant: `O ${DEMO_SERVICE.name.toLowerCase()} custa ${PRICE}. Quer ver um horário?`,
    panel: {
      screen: CONVERSATIONS_SCREEN,
      who: 'Rafael',
      what: 'Respondido às 21:40',
      tone: PanelTone.assistant,
      label: 'Com o assistente',
    },
  },
  {
    day: 'Quarta',
    time: '14:20',
    title: 'Três clientes, e você atendendo.',
    does: 'Ele responde e marca no seu Google Agenda. Você só confere no painel.',
    patient: { kind: PatientKind.text, text: 'Pode ser sexta às 9h?' },
    assistant: 'Marcado: sexta, 9:00. Te lembro um dia antes.',
    panel: {
      screen: AGENDA_SCREEN,
      who: 'Júlia',
      what: 'sex. 9:00',
      tone: PanelTone.assistant,
      label: BY_ASSISTANT,
    },
  },
  {
    day: 'Quinta',
    time: '7:50',
    title: 'Um pedido que só você decide.',
    does: 'Preço é o do cadastro. Desconto e exceção ele passa para você.',
    patient: { kind: PatientKind.text, text: 'Faz mais barato se eu levar uma amiga?' },
    assistant:
      'Os valores são os do cadastro, iguais para todos. Passo seu pedido para o profissional.',
    panel: {
      screen: CONVERSATIONS_SCREEN,
      who: 'Carlos',
      what: 'Pediu uma exceção',
      tone: PanelTone.action,
      label: 'Assumir',
    },
  },
  {
    day: 'Sábado',
    time: '9:05',
    title: 'Remarcar no fim de semana.',
    does: 'Ele acha outro horário livre no seu Google Agenda e troca.',
    patient: { kind: PatientKind.text, text: 'Não vou conseguir segunda às 10h. Tem terça?' },
    assistant: 'Tenho terça, 15:00. Troquei para você: terça, 15:00 às 16:00.',
    panel: {
      screen: AGENDA_SCREEN,
      who: 'Ana',
      what: 'seg. 10:00 → ter. 15:00',
      tone: PanelTone.assistant,
      label: BY_ASSISTANT,
    },
  },
];
