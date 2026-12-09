import { describe, expect, it } from 'vitest';
import { DiagnosisCopy } from './diagnosis-copy';
import { DiagnosisKind, noticesOf, type DiagnosisItem } from './diagnosis-model';
import { Route } from '@/routes';

// H-175, H-176: what the professional reads for each finding: plain Portuguese, what to do, and
// where the button goes.

const item = (over: Partial<DiagnosisItem> = {}): DiagnosisItem => ({
  id: '1',
  kind: DiagnosisKind.slowReplies,
  severity: 'warning',
  code: null,
  appointmentId: null,
  day: null,
  ...over,
});

describe('noticesOf', () => {
  it('is empty when nothing is wrong', () => {
    expect(noticesOf([])).toEqual([]);
  });

  it('says what happened and what to do, with a button that goes to the place', () => {
    const [notice] = noticesOf([item({ kind: DiagnosisKind.sendFailures })]);
    expect(notice?.message).toBe(DiagnosisCopy.kinds.send_failures.message);
    expect(notice?.action).toBe(DiagnosisCopy.kinds.send_failures.action);
    expect(notice?.to).toBe(Route.clinicWhatsapp);
  });

  it('a calendar divergence opens the agenda on its day, one message per kind of divergence', () => {
    const codes = ['event_missing', 'time_moved', 'cancelled_still_in_google', 'double_booked'];
    const messages = codes.map((code) => {
      const [notice] = noticesOf([
        item({ kind: DiagnosisKind.calendarDivergence, code, day: '2027-01-04' }),
      ]);
      expect(notice?.action).toBe(DiagnosisCopy.openAgenda);
      expect(notice?.to).toBe(`${Route.agenda}?dia=2027-01-04`);
      return notice?.message;
    });
    expect(new Set(messages).size).toBe(codes.length);
  });

  it('a divergence without a day (or an unknown code) still opens the agenda', () => {
    const [notice] = noticesOf([
      item({ kind: DiagnosisKind.calendarDivergence, code: 'something_new' }),
    ]);
    expect(notice?.to).toBe(Route.agenda);
    expect(notice?.message).toBe(DiagnosisCopy.divergenceFallback);
  });

  it('keeps the order it gets (the API sends the critical ones first) and counts the rest', () => {
    const notices = noticesOf([
      item({ id: 'a', kind: DiagnosisKind.stuckConversations }),
      item({ id: 'b' }),
      item({ id: 'c', kind: DiagnosisKind.toolErrors }),
    ]);
    expect(notices.map((notice) => notice.id)).toEqual(['a', 'b', 'c']);
    expect(notices[0]?.message).toContain(DiagnosisCopy.more(2));
    expect(DiagnosisCopy.more(2)).toBe('Há mais 2 avisos.');
    expect(notices[1]?.message).not.toContain(DiagnosisCopy.more(2));
  });
});
