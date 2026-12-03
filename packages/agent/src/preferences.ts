import type { AgentPreferences } from '@app/ai';
import type { DayPeriod, Tx } from '@app/db';

// H-80: the structured preferences the owner set in the client's file. Free-text notes and tags
// never come along (H-58); nothing here is health data.

interface PreferenceColumns {
  callName: string | null;
  preferredPeriod: DayPeriod | null;
  preferredWeekdays: number[];
}

export const PREFERENCE_SELECT = {
  callName: true,
  preferredPeriod: true,
  preferredWeekdays: true,
} as const;

export function preferencesOf(contact: PreferenceColumns): AgentPreferences {
  return {
    ...(contact.callName ? { callName: contact.callName } : {}),
    ...(contact.preferredPeriod ? { period: contact.preferredPeriod } : {}),
    weekdays: contact.preferredWeekdays,
  };
}

/** The preferences of the conversation's contact; none for an unknown conversation (simulator). */
export async function conversationPreferences(
  tx: Tx,
  conversationId: string,
): Promise<AgentPreferences> {
  const conversation = await tx.conversation.findUnique({
    where: { id: conversationId },
    select: { contact: { select: PREFERENCE_SELECT } },
  });
  return conversation ? preferencesOf(conversation.contact) : { weekdays: [] };
}
