import { ControlReason, ConversationControl } from '@app/db';

/** Why the conversation reached the professional; urgency sorts first and never reads as routine. */
export const HandoffReason = { urgent: 'urgent', askedHuman: 'asked_human' } as const;
export type HandoffReason = (typeof HandoffReason)[keyof typeof HandoffReason];

const HANDOFF_BY_CONTROL_REASON: Readonly<Record<string, HandoffReason>> = {
  [ControlReason.safety]: HandoffReason.urgent,
  [ControlReason.agentHandoff]: HandoffReason.askedHuman,
};

/** Only while the assistant's handoff is waiting: with the assistant, or after the owner wrote, it is gone. */
export function handoffReasonOf(input: {
  control: ConversationControl;
  controlReason: string | null;
  needsYou: boolean;
}): HandoffReason | null {
  if (input.control !== ConversationControl.human || !input.needsYou) return null;
  return HANDOFF_BY_CONTROL_REASON[input.controlReason ?? ''] ?? null;
}
