import { FakeCalendar } from '@app/core';
import { GOOGLE_BUSY, parseStart, SERVICES } from '@app/ai/lab';
import { ConversationControl, type CalendarResolver, type Tx } from '@app/db';
import { randomUUID } from 'node:crypto';
import type { Clock } from '../../src/conversation/clock.ts';
import type { TurnDeps } from '../../src/conversation/turn-types.ts';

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
}

/** The channel sender: records what would go out, with the conversation row it saw. */
export function captureSender(sent: CapturedSend[]): TurnDeps['send'] {
  return async (tx: Tx, { conversationId, text }) => {
    const row = await tx.conversation.findUnique({ where: { id: conversationId } });
    sent.push({
      conversationId,
      text,
      control: row?.control ?? null,
      turnVersion: row?.turnVersion ?? null,
    });
    return { providerMessageId: `wamid.lab.${randomUUID()}` };
  };
}

/** Busy Google times for the cells that turn them on; our own events land in memory. */
export function fakeCalendar(): CalendarResolver {
  const google = new FakeCalendar();
  google.externalBusy = GOOGLE_BUSY.map(({ serviceId, start }) => {
    const minutes = SERVICES.find((service) => service.id === serviceId)?.minutes ?? 0;
    const begin = parseStart(start);
    return { start: begin, end: new Date(begin.getTime() + minutes * MS_PER_MINUTE) };
  });
  const link = { provider: google, calendarId: LAB_CALENDAR, onFailure: () => Promise.resolve() };
  return () => Promise.resolve(() => link);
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
