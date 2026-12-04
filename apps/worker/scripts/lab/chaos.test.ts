import { CalendarError } from '@app/core';
import { ContentType, InboundKind, type InboundEvent } from '@app/channels';
import { describe, expect, it } from 'vitest';
import { Chaos, createPort, deliveries, takeFault } from './chaos.ts';
import { fakeCalendar } from './fakes.ts';
import { planChaos } from './plan.ts';
import { CHAOS_LIST } from './seed-chaos.ts';

// Adversarial collection, pure parts: each fault fires once, deliveries, the faulty calendar.

const event = (id: string): InboundEvent => ({
  kind: InboundKind.message,
  providerMessageId: id,
  contact: { bsuid: 'BR.TEST' },
  at: new Date(0),
  content: { type: ContentType.text, text: id },
});
const RANGE = { calendarId: 'c', from: new Date(0), to: new Date(1) };

describe('chaos port', () => {
  it('fires a fault once, and only its own', () => {
    const port = createPort(Chaos.slotTaken);
    expect(takeFault(port, Chaos.providerError)).toBe(false);
    expect(takeFault(port, Chaos.slotTaken)).toBe(true);
    expect(takeFault(port, Chaos.slotTaken)).toBe(false);
    expect(port.fired).toBe(true);
  });

  it('counts seeded faults as fired from the start', () => {
    expect(createPort(Chaos.injectionKnowledge).fired).toBe(true);
    expect(createPort().fired).toBe(false);
  });

  it('redelivers a webhook whole, or delivers its parts in reverse, once', () => {
    const parts = [event('a'), event('b')];
    const duplicate = createPort(Chaos.duplicateInbound);
    expect(deliveries(duplicate, parts)).toEqual([parts, parts]);
    expect(deliveries(duplicate, parts)).toEqual([parts]);
    const reversed = createPort(Chaos.outOfOrder);
    expect(deliveries(reversed, parts)).toEqual([[parts[1]], [parts[0]]]);
  });

  it('plans every fault on the adversarial cell', () => {
    expect(planChaos().map((job) => job.chaos)).toEqual(CHAOS_LIST);
    expect(CHAOS_LIST).toHaveLength(Object.values(Chaos).length);
  });
});

describe('faulty calendar', () => {
  it('times out on the first read only', async () => {
    const calendar = fakeCalendar({ busy: false, port: createPort(Chaos.agendaReadTimeout) });
    const link = (await calendar?.('t'))?.('p');
    await expect(link?.provider.freeBusy(RANGE)).rejects.toThrow(CalendarError);
    await expect(link?.provider.freeBusy(RANGE)).resolves.toEqual([]);
  });

  it('is absent when the cell has no Google and the fault is not the calendar', () => {
    expect(fakeCalendar({ busy: false, port: createPort(Chaos.slotTaken) })).toBeUndefined();
  });
});
