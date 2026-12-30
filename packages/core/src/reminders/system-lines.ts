import { AutoMessageKind } from './auto-message-kinds.ts';

// H-290: the messages that carry something the professional's text cannot drop: the review link,
// how to take the freed slot, and what the questionnaire is with its link.

const EXAMPLE_MINUTES = 30;

export const waitlistLine = (minutes: number): string =>
  `Responda SIM em até ${String(minutes)} minutos. O horário fica com quem confirmar primeiro.`;
export const anamnesisLine = (url: string): string =>
  `Responder é opcional e você pode pular qualquer pergunta; as respostas vão só para o profissional. ${url}`;

/** What the editor shows as the system's own lines, with fictitious values. */
export const SYSTEM_LINE_EXAMPLES: Partial<Record<AutoMessageKind, string>> = {
  [AutoMessageKind.reviewRequest]: 'https://g.page/r/seu-link',
  [AutoMessageKind.waitlistOffer]: waitlistLine(EXAMPLE_MINUTES),
  [AutoMessageKind.anamnesisLink]: anamnesisLine('https://link-do-formulario'),
};
