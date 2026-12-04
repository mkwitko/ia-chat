import { CalendarAuthError, CalendarError, FakeCalendar } from '@app/core';
import { describe, expect, it, vi } from 'vitest';
import { AgendaError, AgendaFailure } from '../agenda/types.ts';
import { externalBusyOf, type CalendarLink } from './link.ts';

// H-86: a transient read failure is retried once; a dead token is not.

const RANGE = { from: new Date('2027-01-04T12:00:00Z'), to: new Date('2027-01-04T15:00:00Z') };
const BUSY = { start: RANGE.from, end: new Date('2027-01-04T13:00:00Z') };

function linkFailing(first: Error) {
  const google = new FakeCalendar();
  google.externalBusy = [BUSY];
  const real = google.freeBusy.bind(google);
  const freeBusy = vi.fn(real).mockRejectedValueOnce(first);
  google.freeBusy = freeBusy;
  const onFailure = vi.fn(() => Promise.resolve());
  const link: CalendarLink = { provider: google, calendarId: 'atendimentos', onFailure };
  return { link, freeBusy, onFailure };
}

describe('externalBusyOf', () => {
  it('reads again once after a timeout and returns the busy times', async () => {
    const { link, freeBusy, onFailure } = linkFailing(new CalendarError('timeout'));
    expect(await externalBusyOf(link, RANGE)).toEqual([BUSY]);
    expect(freeBusy).toHaveBeenCalledTimes(2);
    expect(onFailure).not.toHaveBeenCalled();
  });

  it('does not retry a revoked token: nothing is offered', async () => {
    const { link, freeBusy, onFailure } = linkFailing(new CalendarAuthError('revoked'));
    await expect(externalBusyOf(link, RANGE)).rejects.toEqual(
      new AgendaFailure(AgendaError.calendarUnavailable),
    );
    expect(freeBusy).toHaveBeenCalledOnce();
    expect(onFailure).toHaveBeenCalledOnce();
  });
});
