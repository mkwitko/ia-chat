import type { ChatModelAdapter } from '@assistant-ui/react';
import { ApiError } from '@/lib/api';
import { askChat, type ChatReply, type ScreenLink } from './config-chat-api';
import { answersPart, changesPart, linksPart, listsPart, textPart, toLines } from './chat-model';
import { ConfigChatCopy as Copy } from './config-chat-copy';

const PAYMENT_REQUIRED = 402;

function replyParts({ reply, changes, links, lists, answers }: ChatReply) {
  return [
    textPart(reply),
    ...(lists.length > 0 ? [listsPart(lists)] : []),
    ...(answers.length > 0 ? [answersPart(answers)] : []),
    ...(changes.length > 0 ? [changesPart({ id: crypto.randomUUID(), changes })] : []),
    ...(links.length > 0 ? [linksPart(links)] : []),
  ];
}

/** Mirrors apps/api/src/http.ts (H-279). */
const Limit = { month: 'chat_month_limit', total: 'chat_total_limit' } as const;
const SCREENS: ScreenLink = { label: Copy.allScreens, to: '/mais' };
const PLANS: ScreenLink = { label: Copy.plans, to: '/mais/conta/assinatura' };

/** Why the chat is closed to this account now, or null when the failure is another. */
export function closedReason(error: unknown): { text: string; links: ScreenLink[] } | null {
  if (!(error instanceof ApiError)) return null;
  if (error.code === Limit.month) return { text: Copy.monthLimit, links: [SCREENS] };
  if (error.code === Limit.total) return { text: Copy.totalLimit, links: [PLANS, SCREENS] };
  return error.status === PAYMENT_REQUIRED ? { text: Copy.locked, links: [PLANS, SCREENS] } : null;
}

/** Said in the chat, not in a toast: before the plan is on, the screens still work. */
function failureParts(error: unknown) {
  const closed = closedReason(error);
  if (!closed) return [textPart(Copy.failed)];
  return [textPart(`${closed.text} ${Copy.limitHint}`), linksPart(closed.links)];
}

/** H-276: assistant-ui's local runtime over our own route. */
export const configChatAdapter: ChatModelAdapter = {
  async run({ messages }) {
    try {
      return { content: replyParts(await askChat(toLines(messages))) };
    } catch (error) {
      return { content: failureParts(error) };
    }
  },
};
