import { ToolName } from '@app/agent';
import { joined, plain, recentSaid, turnMessages } from './turn-text.ts';
import type { ToolContext } from './tools.ts';

// FID-03 (H-142): the person withdrew the go-ahead in this turn ("espera", "não marca ainda",
// "quero falar com o profissional"): the effect tools refuse for the turn; the handoff still
// works. A go-ahead written after the last stop ("espera... ok, pode marcar às 15h") wins. Word
// lists on the turn's text, read as one boolean (like H-122); the text is never kept.

const STOP = [
  /\bnao (?:marca|marque|marcar|agenda|agende|agendar|confirma|confirme|cancela|cancele|remarca|remarque)\b/g,
  // "espera", "espere", but not "fico na espera" nor "lista de espera" (H-244).
  /(?<!\b(?:na|a|da|em|de) )\besper[ae]\b/g,
  /\bpera(?:i| ai| la)\b/g,
  // H-244: "ainda não recebi o endereço" is news, not a stop.
  /\bainda nao\b(?! (?:recebi|tenho|fui|fiz|paguei|conheco|chegou|veio)\b)/g,
  /\bfalar com (?:o |a )?(?:profissional|doutor|doutora|dr|dra|quiropraxista|atendente|humano|alguem|uma pessoa)\b/g,
  // H-244: "vou ver com meu marido quem me leva" is logistics.
  /\b(?:vou|deixa eu|deixe eu|preciso) (?:ver|pensar|confirmar com)\b(?![^.,!?\n]* (?:quem|como) )/g,
  /\bte aviso\b/g,
  /\bdepois (?:eu )?(?:vejo|confirmo|falo|marco)\b/g,
];
const GO = [
  /(?<!\bnao )\bpode (?:marcar|agendar|ser|confirmar|fechar|remarcar|cancelar)\b/g,
  /(?<!\b(?:nao|depois|depois eu) )\bconfirm(?:o|ado|ada)\b/g,
  /\b(?:sim|fechado|combinado)\b/g,
];

const NONE = -1;

function lastIndex(text: string, patterns: readonly RegExp[]): number {
  return Math.max(
    NONE,
    ...patterns.flatMap((pattern) => [...text.matchAll(pattern)].map((match) => match.index)),
  );
}

/** True when the text holds a stop signal with no go-ahead after it. */
export function withdrawn(text: string): boolean {
  const said = plain(text);
  const stop = lastIndex(said, STOP);
  return stop > NONE && stop > lastIndex(said, GO);
}

export const AUTHORIZATION_WITHDRAWN = {
  erro: 'autorizacao_retirada',
  instrucao: `Nada foi feito: nesta mensagem a pessoa pediu para esperar, para não fazer ainda ou para falar com o profissional. Não agende, não altere e não registre nada agora; não diga que fez. Se ela pediu o profissional, use ${ToolName.handoff}.`,
} as const;

export type SignalContext = Pick<ToolContext, 'db' | 'tenantId' | 'conversationId'>;

/** Whether this turn's messages withdrew the go-ahead. */
export async function turnWithdrawn(context: SignalContext): Promise<boolean> {
  return withdrawn(joined(turnMessages(await recentSaid(context))));
}
