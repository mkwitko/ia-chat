import type { ConfigState } from '@app/core';
import type { Fetched, Path } from './fetched.ts';

// H-289: the latest conversations and charges for the settings chat. The text of the messages is
// dropped here: nothing past this point has it.

const HUMAN = 'human';
const APPROVED = 'approved';
const URGENT = 'urgent';
const WAITING: ReadonlySet<string> = new Set(['needs_you', 'awaiting_approval']);

type Read = <P extends Path>(path: P) => Promise<Fetched[P]>;
type Talk = Pick<ConfigState, 'conversations' | 'charges' | 'paymentsReady'>;

export async function talkOf(read: Read): Promise<Talk> {
  const [conversations, { charges }, payments] = await Promise.all([
    read('conversations'),
    read('charges'),
    read('payments'),
  ]);
  return {
    conversations: conversations.map((one) => ({
      id: one.id,
      contactId: one.contactId,
      withYou: one.control === HUMAN,
      personal: one.personal,
      waiting: !one.personal && WAITING.has(one.state),
      urgent: one.handoffReason === URGENT,
      since: one.lastMessage?.at ?? null,
    })),
    charges: charges.map(({ id, contactId, amountCents, description, dueDate, status }) => ({
      id,
      contactId,
      amountCents,
      description,
      dueDate,
      status,
    })),
    paymentsReady: payments.enabled && payments.status === APPROVED,
  };
}
