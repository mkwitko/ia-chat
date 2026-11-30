import { PILOT_PACKAGES } from './hero-chat-fixtures.ts';
import { formatBrlShort } from './money.ts';

// "Uma semana no consultório" on the landing: four real moments, each with what the patient sends,
// what the assistant answers and what the professional sees in the panel. Patients and words are
// made up; the packages are the pilot's real ones. Every capability shown is live today.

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

const [small, large] = PILOT_PACKAGES;
const CONVERSATIONS_SCREEN = 'Painel · Conversas';
const packages = `${String(small.sessions)} sessões por ${formatBrlShort(small.priceCents)} ou ${String(large.sessions)} por ${formatBrlShort(large.priceCents)}`;

export const WEEK_MOMENTS: readonly WeekMoment[] = [
  {
    day: 'Segunda',
    time: '21:40',
    title: 'Áudio depois do expediente.',
    does: 'O assistente entende o áudio e responde com os pacotes do seu cadastro.',
    patient: { kind: PatientKind.audio, text: '0:12' },
    assistant: `Temos, sim: ${packages}. Quer marcar a primeira?`,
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
    title: 'Três pacientes, e você atendendo.',
    does: 'Ele responde, marca e manda o Pix do sinal. Você só confere o comprovante.',
    patient: { kind: PatientKind.photo, text: 'Comprovante do Pix' },
    assistant: 'Recebi o comprovante. Assim que for conferido, sexta às 9:00 fica garantido.',
    panel: {
      screen: 'Painel · Início',
      who: 'Sinal de Júlia',
      what: 'Comprovante recebido',
      tone: PanelTone.action,
      label: 'Confirmar',
    },
  },
  {
    day: 'Quinta',
    time: '7:50',
    title: 'Uma mensagem urgente.',
    does: 'Ele não orienta sobre saúde. Indica o SAMU 192 e chama você na hora.',
    patient: { kind: PatientKind.text, text: 'Travei as costas, não consigo levantar' },
    assistant:
      'Não consigo orientar sobre saúde por aqui. Se for urgente, ligue para o SAMU 192. Já avisei o consultório.',
    panel: {
      screen: CONVERSATIONS_SCREEN,
      who: 'Carlos',
      what: 'Possível urgência',
      tone: PanelTone.danger,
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
      screen: 'Google Agenda',
      who: 'Ana',
      what: 'seg. 10:00 → ter. 15:00',
      tone: PanelTone.assistant,
      label: 'Pelo assistente',
    },
  },
];
