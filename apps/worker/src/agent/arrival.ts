import { VisitNotice } from '@app/agent';
import type { RespondInput, TurnReply } from '../conversation/turn-types.ts';
import { plain } from './turn-text.ts';

// H-301 (pilot, 30/12/2026): "Cheguei" got "te respondo por aqui" and the person waited at the
// gate. Read by code, so the professional is always told, whatever the model does.

const ARRIVED =
  /\b(?:cheguei|chegamos|(?:to|tou|estou|estamos) (?:aqui|ai|na frente|em frente|na porta|no portao))\b/;
/** Home, work or another day: not at the clinic's door. */
const ELSEWHERE = /\b(?:nao|em casa|viagem|trabalho|ontem|quando|cheguei a)\b/;
const WORDS = /[^\p{L}\p{N}]+/u;
// ponytail: only a short message is an arrival for sure; a longer one is the model's to read.
const MAX_WORDS = 8;

export function saysArrived(text: string): boolean {
  const said = plain(text);
  const words = said.split(WORDS).filter(Boolean);
  return words.length <= MAX_WORDS && ARRIVED.test(said) && !ELSEWHERE.test(said);
}

/** The answer goes out as it is; the professional is told somebody is at the door. */
export const withArrival = (reply: TurnReply, { messages }: RespondInput): TurnReply =>
  saysArrived(messages.map((message) => message.text ?? '').join('\n'))
    ? { ...reply, visitNotice: VisitNotice.arrived }
    : reply;
