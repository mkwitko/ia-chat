import type { AgentPreferences } from '@app/ai';
import { timePreferences, type StoredFact } from '@app/core';
import type { DayPeriod, Tx } from '@app/db';

// H-80: the structured preferences the owner set in the client's file. Free-text notes and tags
// never come along (H-58); nothing here is health data. JOR-03 (H-127): what the client said
// (contact_facts) fills only what the owner left empty, and only while it has not expired.

interface PreferenceColumns {
  callName: string | null;
  preferredPeriod: DayPeriod | null;
  preferredWeekdays: number[];
  returningClient: boolean;
  facts?: readonly StoredFact[] | undefined;
}

const FACT_SELECT = {
  kind: true,
  source: true,
  period: true,
  weekdays: true,
  serviceId: true,
  expiresAt: true,
} as const;

export const PREFERENCE_SELECT = {
  callName: true,
  preferredPeriod: true,
  preferredWeekdays: true,
  returningClient: true,
  facts: { select: FACT_SELECT },
} as const;

export function preferencesOf(contact: PreferenceColumns, now: Date): AgentPreferences {
  const owner = { period: contact.preferredPeriod, weekdays: contact.preferredWeekdays };
  const times = timePreferences(owner, contact.facts ?? [], now);
  return {
    ...(contact.callName ? { callName: contact.callName } : {}),
    ...(times.period ? { period: times.period } : {}),
    weekdays: times.weekdays,
    ...(contact.returningClient ? { markedClient: true } : {}),
    ...(times.fromPatient ? { fromPatient: true } : {}),
  };
}

/** The preferences of the conversation's contact; none for an unknown conversation (simulator). */
export async function conversationPreferences(
  tx: Tx,
  { conversationId, now }: { conversationId: string; now: Date },
): Promise<AgentPreferences> {
  const conversation = await tx.conversation.findUnique({
    where: { id: conversationId },
    select: { contact: { select: PREFERENCE_SELECT } },
  });
  return conversation ? preferencesOf(conversation.contact, now) : { weekdays: [] };
}
