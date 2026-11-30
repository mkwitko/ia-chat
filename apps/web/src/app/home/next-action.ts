import { HandoffReason, InboxState, type ConversationSummary } from '../inbox/inbox-api';
import type { HomeAppointment, HomeView } from './home-api';
import { StatusKind, type TopStatus } from './status-model';

// Início shows one "next thing to do" at the top (owner, 30/11/2026). Safety first, then what
// stops the service, then people waiting, then setup, then attendance marks. Pure, so tested.

export const NextKind = {
  conversation: 'conversation',
  status: 'status',
  toMark: 'to_mark',
  none: 'none',
} as const;

export type NextAction =
  | { kind: typeof NextKind.conversation; item: ConversationSummary; more: number }
  | { kind: typeof NextKind.status; status: TopStatus }
  | { kind: typeof NextKind.toMark; item: HomeAppointment }
  | { kind: typeof NextKind.none };

const WAITING: readonly InboxState[] = [InboxState.needsYou, InboxState.awaitingApproval];
const isSetupOrPayment = (status: TopStatus) =>
  status.kind === StatusKind.setup || status.kind === StatusKind.payment;

export function nextActionOf({ home, status }: { home: HomeView; status: TopStatus }): NextAction {
  const waiting = home.attention.conversations.filter((item) => WAITING.includes(item.state));
  // The API already sorts urgent first; the check keeps the rule here, not in the sort.
  const urgent = waiting.find((item) => item.handoffReason === HandoffReason.urgent);
  if (urgent) return conversation(urgent, waiting);
  if (status.kind === StatusKind.problem) return { kind: NextKind.status, status };
  const [first] = waiting;
  if (first) return conversation(first, waiting);
  if (isSetupOrPayment(status)) return { kind: NextKind.status, status };
  const [mark] = home.attention.toMark;
  if (mark) return { kind: NextKind.toMark, item: mark };
  return { kind: NextKind.none };
}

function conversation(item: ConversationSummary, waiting: ConversationSummary[]): NextAction {
  return { kind: NextKind.conversation, item, more: waiting.length - 1 };
}
