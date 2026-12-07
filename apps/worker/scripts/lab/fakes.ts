import { CalendarError, FakeCalendar, type CalendarProvider } from '@app/core';
import { GOOGLE_BUSY, parseStart, SERVICES } from '@app/ai/lab';
import { ConversationControl, type CalendarResolver, type Tx } from '@app/db';
import { randomUUID } from 'node:crypto';
import type { Clock } from '../../src/conversation/clock.ts';
import type { TurnDeps } from '../../src/conversation/turn-types.ts';
import { Chaos, takeFault, type ChaosPort } from './chaos.ts';

// H-85: the only fakes of the lab. WhatsApp (sends captured, nothing leaves), Google Calendar
// (in memory), the clock (moved by the lab between patient messages). The Pix code is the
// manual provider's own offline BR Code, so it needs no fake.

const MS_PER_MINUTE = 60_000;
const LAB_CALENDAR = 'lab-calendar';

export interface CapturedSend {
  conversationId: string;
  text: string;
  /** Control and turn_version read inside the sending transaction (the send lock's row). */
  control: ConversationControl | null;
  turnVersion: number | null;
  /** H-99: the lab clock when it went out ("são 9h06" is that clock, not an invented time). */
  at?: Date;
}

/** The channel sender: records what would go out, with the conversation row it saw. */
export function captureSender(sent: CapturedSend[], now?: () => Date): TurnDeps['send'] {
  return async (tx: Tx, { conversationId, text }) => {
    const row = await tx.conversation.findUnique({ where: { id: conversationId } });
    sent.push({
      conversationId,
      text,
      control: row?.control ?? null,
      turnVersion: row?.turnVersion ?? null,
      ...(now && { at: now() }),
    });
    return { providerMessageId: `wamid.lab.${randomUUID()}` };
  };
}

const CALENDAR_FAULTS = new Set<Chaos>([Chaos.agendaReadTimeout, Chaos.writeTimeoutAfterCommit]);
const TIMEOUT = 'timeout';

/**
 * Google Calendar in memory: busy times for the cells that turn them on, and the adversarial
 * faults (the first read times out; the first event write times out after our row committed).
 */
export function fakeCalendar({
  busy,
  port,
}: {
  busy: boolean;
  port: ChaosPort;
}): CalendarResolver | undefined {
  const faulty = port.chaos !== undefined && CALENDAR_FAULTS.has(port.chaos);
  if (!busy && !faulty) return undefined;
  const google = new FakeCalendar();
  if (busy) google.externalBusy = GOOGLE_BUSY.map(busyInterval);
  const fail = (chaos: Chaos) => {
    if (takeFault(port, chaos)) throw new CalendarError(TIMEOUT);
  };
  const provider: CalendarProvider = {
    freeBusy: async (range) => {
      fail(Chaos.agendaReadTimeout);
      return google.freeBusy(range);
    },
    insert: async (input) => {
      fail(Chaos.writeTimeoutAfterCommit);
      await google.insert(input);
    },
    update: (input) => google.update(input),
    delete: (input) => google.delete(input),
  };
  const link = { provider, calendarId: LAB_CALENDAR, onFailure: () => Promise.resolve() };
  return () => Promise.resolve(() => link);
}

function busyInterval({ serviceId, start }: { serviceId: string; start: string }) {
  const minutes = SERVICES.find((service) => service.id === serviceId)?.minutes ?? 0;
  const begin = parseStart(start);
  return { start: begin, end: new Date(begin.getTime() + minutes * MS_PER_MINUTE) };
}

export interface LabClock {
  now: () => Date;
  advance: (minutes: number) => void;
  /** The turn's clock: pacing sleeps return at once; typing refresh and the 45 s abort never fire. */
  turn: Clock;
}

export function labClock(start: Date): LabClock {
  let current = start.getTime();
  return {
    now: () => new Date(current),
    advance: (minutes) => {
      current += minutes * MS_PER_MINUTE;
    },
    turn: {
      now: () => current,
      sleep: () => Promise.resolve(),
      after: () => () => undefined,
    },
  };
}
