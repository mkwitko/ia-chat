import { AgentCopy, identified, type ToolEffects } from '@app/agent';
import type { RespondInput } from '../conversation/turn.ts';
import { withBookingLink } from './booking-link-tool.ts';
import type { AgentInput } from './context.ts';

// H-244: the history marks its lines ("[áudio transcrito]") and the model sometimes copies the mark;
// WhatsApp bold has one asterisk and there are no headings.
const HISTORY_MARK = /^(?:\s*\[[^\]\n]{1,160}\])+\s*/;
const DOUBLE_BOLD = /\*\*([^*\n]+)\*\*/g;
const HEADING = /^#{1,6}\s+/gm;

export const whatsappText = (text: string): string =>
  text.replace(HISTORY_MARK, '').replace(DOUBLE_BOLD, '*$1*').replace(HEADING, '');

/** The model's text with the persona, the audio notice and the tool links (H-83, H-210) in code. */
export function replyText(
  text: string,
  { input, turn, effects }: { input: AgentInput; turn: RespondInput; effects: ToolEffects },
): string {
  const base = audioNotice(identified(whatsappText(text), input), turn);
  return [effects.bookingLink, effects.paymentLink].reduce<string>(
    (reply, link) => withBookingLink(reply, link),
    base,
  );
}

/** Spec 03: an audio cut at three minutes is always said, whatever the model wrote. */
function audioNotice(text: string, turn: RespondInput): string {
  return turn.messages.some((message) => message.audioTruncated)
    ? `${text}\n\n${AgentCopy.audioTruncated}`
    : text;
}
