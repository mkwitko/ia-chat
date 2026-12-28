import type { ChatModelAdapter } from '@assistant-ui/react';
import { ApiError } from '@/lib/api';
import { queryClient } from '@/lib/query';
import { askChat, gapsQuery, type ChatReply } from './config-chat-api';
import { changesPart, linksPart, textPart, toLines } from './chat-model';
import { ConfigChatCopy as Copy } from './config-chat-copy';

const PAYMENT_REQUIRED = 402;

function replyParts({ reply, changes, links }: ChatReply) {
  return [
    textPart(reply),
    ...(changes.length > 0 ? [changesPart({ id: crypto.randomUUID(), changes })] : []),
    ...(links.length > 0 ? [linksPart(links)] : []),
  ];
}

/** Said in the chat, not in a toast: before the plan is on, the screens still work. */
async function failureParts(error: unknown) {
  if (!(error instanceof ApiError) || error.status !== PAYMENT_REQUIRED)
    return [textPart(Copy.failed)];
  const links = await queryClient
    .query(gapsQuery)
    .then(({ gaps }) => gaps.map((gap) => gap.link))
    .catch(() => []);
  return [textPart(Copy.locked), ...(links.length > 0 ? [linksPart(links)] : [])];
}

/** H-276: assistant-ui's local runtime over our own route. */
export const configChatAdapter: ChatModelAdapter = {
  async run({ messages }) {
    try {
      return { content: replyParts(await askChat(toLines(messages))) };
    } catch (error) {
      return { content: await failureParts(error) };
    }
  },
};
