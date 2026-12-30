import { AFTER_BOOKING, OPEN_AFTER_BOOKING } from '@app/ai';
import { joined, plain, recentSaid, turnMessages, type Said } from './turn-text.ts';
import type { ToolContext } from './tools.ts';

// H-294 (pilot, 30/12/2026): the professional wrote "me fala a hora que tento remanejar", the person
// chose a free time and it was booked. Every booking told the model to register an earlier side
// request, so it took those words for one: an odd extra sentence, a false question and a pause.
// Only a promise of the assistant's own, not answered yet, is a side request still open.

/** "o profissional responde", "vou confirmar com ele", "te respondo isso": loose on purpose, a
 * false match only brings back a reminder that is itself conditional. */
const PROMISE = /\b(?:respond\w*|retorn\w*|verific\w*|(?:confirm|consult|pergunt|fal)\w* com)\b/;
/** An older promise belongs to another visit. */
const OPEN_MS = 86_400_000;
const WORDS = /[^\p{L}\p{N}:]+/u;
const ACCEPTANCE = new Set(
  (
    'sim s ss isso ok okay pode ser claro certo fechado fechou combinado beleza blz perfeito otimo ' +
    'confirmo confirmado quero marca marcar marque agenda agendar agende esse este horario mesmo ' +
    'por favor pfv obrigado obrigada as'
  ).split(' '),
);
const CLOCK = /^\d{1,2}(?::\d{2}|h\d{0,2})?$/;

/** The assistant said the professional would answer something, and nobody has answered it. */
export function promisePending(said: readonly Said[], now: Date): boolean {
  const answered = said.findLastIndex((one) => one.professional);
  return said
    .slice(answered + 1)
    .some(
      (one) =>
        !one.patient &&
        now.getTime() - one.createdAt.getTime() < OPEN_MS &&
        PROMISE.test(plain(one.text)),
    );
}

/** "Sim", "pode marcar", "às 19h": the message accepts the time and asks for nothing else. */
export function onlyAccepts(text: string): boolean {
  if (text.includes('?')) return false;
  const words = plain(text).split(WORDS).filter(Boolean);
  return words.length > 0 && words.every((word) => ACCEPTANCE.has(word) || CLOCK.test(word));
}

/** H-295: what to do next about another request of the person's, if one is still open. */
export async function sideRequestStep(context: ToolContext): Promise<{ proximo_passo?: string }> {
  const said = await recentSaid(context);
  const judged = await context.openRequest?.(said);
  if (judged) return { proximo_passo: OPEN_AFTER_BOOKING };
  if (judged === false) return {};
  return promisePending(said, context.now) ? { proximo_passo: AFTER_BOOKING } : {};
}

export const NOTHING_PENDING = {
  erro: 'sem_duvida_pendente',
  instrucao:
    'Nada foi registrado: não há pedido da pessoa em aberto. O que o profissional escreveu antes já está resolvido. Confirme o agendamento e não fale de pendência, de remanejamento nem de resposta futura.',
} as const;

/** The refusal for a question registered right after a booking when nobody asked one. */
export async function nothingPending(context: ToolContext): Promise<object | undefined> {
  if (!context.effects.booking) return undefined;
  const said = await recentSaid(context);
  const judged = await context.openRequest?.(said);
  if (judged) return undefined;
  if (judged === false) return NOTHING_PENDING;
  if (promisePending(said, context.now)) return undefined;
  return onlyAccepts(joined(turnMessages(said))) ? NOTHING_PENDING : undefined;
}
