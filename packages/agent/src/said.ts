import type { LastExchange } from '@app/ai';
import type { AgentInput } from './input.ts';

// What each side wrote in the chat, as the checks read it.

export const ASSISTANT_ROLE = 'assistant';
export const USER_ROLE = 'user';
export const LINE_JOIN = '\n';

/** H-163: the assistant's last reply, and what the person wrote after it and before it. */
export function lastExchange(input: AgentInput): LastExchange | undefined {
  const { history } = input;
  const isReply = (message: { role: string }) => message.role === ASSISTANT_ROLE;
  const at = history.findLastIndex(isReply);
  if (at < 0) return undefined;
  const previous = history.slice(0, at).findLastIndex(isReply);
  const written = (from: number, to: number) =>
    textOf({ history: history.slice(from, to) }, USER_ROLE).join(LINE_JOIN);
  return {
    assistant: textOf({ history: history.slice(at, at + 1) }, ASSISTANT_ROLE).join(LINE_JOIN),
    patient: written(at + 1, history.length),
    before: written(previous + 1, at),
    services: input.profile.services.map((service) => service.name),
  };
}

/** The plain-text messages of one role. */
export function textOf({ history }: Pick<AgentInput, 'history'>, role: string): string[] {
  return history.flatMap((message) =>
    // H-191: the raw text (JSON.stringify turned a line break into a literal "\\n").
    message.role === role && !Array.isArray(message.content) ? [message.content] : [],
  );
}
