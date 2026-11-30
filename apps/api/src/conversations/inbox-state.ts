import { ConversationControl } from '@app/db';

export const InboxState = {
  awaitingApproval: 'awaiting_approval',
  needsYou: 'needs_you',
  human: 'human',
  assistant: 'assistant',
} as const;
export type InboxState = (typeof InboxState)[keyof typeof InboxState];

export const Author = {
  patient: 'patient',
  assistant: 'assistant',
  professional: 'professional',
  system: 'system',
} as const;
export type Author = (typeof Author)[keyof typeof Author];

/** Awaiting you: the professional has the conversation and the last word is not theirs. */
export function stateOf(input: {
  control: ConversationControl;
  hasDraft: boolean;
  lastAuthor: Author | null;
}): InboxState {
  if (input.hasDraft) return InboxState.awaitingApproval;
  if (input.control === ConversationControl.ai) return InboxState.assistant;
  return input.lastAuthor === Author.professional ? InboxState.human : InboxState.needsYou;
}
