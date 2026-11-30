import { describe, expect, it } from 'vitest';
import { Control, HandoffReason, InboxState, type ConversationSummary } from '../inbox/inbox-api';
import type { HomeAppointment, HomeView } from './home-api';
import { NextKind, nextActionOf } from './next-action';
import { StatusKind, type TopStatus } from './status-model';

const action = { label: 'Abrir', to: '/x' };
const OK: TopStatus = { kind: StatusKind.ok };
const PROBLEM: TopStatus = { kind: StatusKind.problem, title: 'WhatsApp desconectado', action };
const SETUP: TopStatus = { kind: StatusKind.setup, title: 'Horários', done: 1, total: 6, action };

const conversation = (
  id: string,
  over: Partial<ConversationSummary> = {},
): ConversationSummary => ({
  id,
  name: id,
  phone: null,
  control: Control.human,
  state: InboxState.needsYou,
  handoffReason: null,
  unreadCount: 0,
  lastMessage: null,
  ...over,
});
const urgent = { handoffReason: HandoffReason.urgent } as const;
const mark: HomeAppointment = {
  id: 'a1',
  startsAt: '2027-01-05T12:00:00Z',
  status: 'scheduled',
  contactId: 'c1',
  patientName: 'Ana',
  serviceName: 'Sessão',
};

const homeWith = (conversations: ConversationSummary[], toMark: HomeAppointment[] = []): HomeView =>
  ({ attention: { conversations, toMark } }) as unknown as HomeView;

describe('nextActionOf', () => {
  it('puts an urgent patient above everything, even a service problem', () => {
    const next = nextActionOf({
      home: homeWith([conversation('a'), conversation('b', urgent)]),
      status: PROBLEM,
    });
    expect(next).toMatchObject({ kind: NextKind.conversation, item: { id: 'b' }, more: 1 });
  });

  it('puts what stops the service above a routine request', () => {
    expect(nextActionOf({ home: homeWith([conversation('a')]), status: PROBLEM }).kind).toBe(
      NextKind.status,
    );
  });

  it('puts a waiting person above the setup step and the attendance marks', () => {
    const next = nextActionOf({ home: homeWith([conversation('a')], [mark]), status: SETUP });
    expect(next.kind).toBe(NextKind.conversation);
  });

  it('falls back to setup, then to the attendance mark, then to nothing', () => {
    expect(nextActionOf({ home: homeWith([], [mark]), status: SETUP }).kind).toBe(NextKind.status);
    expect(nextActionOf({ home: homeWith([], [mark]), status: OK }).kind).toBe(NextKind.toMark);
    expect(nextActionOf({ home: homeWith([]), status: OK }).kind).toBe(NextKind.none);
  });

  it('ignores conversations the assistant is handling', () => {
    const quiet = conversation('a', { state: InboxState.assistant, control: Control.ai });
    expect(nextActionOf({ home: homeWith([quiet]), status: OK }).kind).toBe(NextKind.none);
  });
});
