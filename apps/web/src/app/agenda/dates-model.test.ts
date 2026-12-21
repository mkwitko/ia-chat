import { describe, expect, it } from 'vitest';
import { TimeOffKind } from './agenda-api';
import { entryDays, mergeDates, type DateEntry } from './dates-model';

const TZ = 'America/Sao_Paulo';
interface OffInput {
  kind: TimeOffKind;
  startsAt: string;
  endsAt: string;
  reason?: string;
}
const off = (id: string, input: OffInput) => ({ id, reason: null, professionalId: 'p', ...input });

const at = (list: DateEntry[], index: number): DateEntry => {
  const entry = list[index];
  if (!entry) throw new Error(`no entry at ${String(index)}`);
  return entry;
};

describe('merged dates', () => {
  const timeOffs = [
    off('v', {
      kind: TimeOffKind.vacation,
      startsAt: '2027-02-01T03:00:00Z',
      endsAt: '2027-02-11T03:00:00Z',
    }),
    off('h', {
      kind: TimeOffKind.block,
      startsAt: '2027-01-20T03:00:00Z',
      endsAt: '2027-01-21T03:00:00Z',
      reason: 'Feriado',
    }),
    off('old', {
      kind: TimeOffKind.block,
      startsAt: '2026-12-01T03:00:00Z',
      endsAt: '2026-12-02T03:00:00Z',
    }),
    off('part', {
      kind: TimeOffKind.block,
      startsAt: '2027-01-10T12:00:00Z',
      endsAt: '2027-01-10T15:00:00Z',
    }),
  ];
  const exceptions = {
    weekdays: [6],
    dates: ['2027-01-05'],
    overrides: [{ date: '2027-01-15', windows: [{ start: '09:00', end: '12:00' }] }],
  };
  const list = mergeDates({ timeOffs, exceptions, timezone: TZ, today: '2026-12-21' });

  it('mixes both sources, earliest first, and drops what already ended', () => {
    expect(list.map((entry) => entry.from)).toEqual([
      '2027-01-05',
      '2027-01-10',
      '2027-01-15',
      '2027-01-20',
      '2027-02-01',
    ]);
  });

  it('gives each a plain label', () => {
    expect(list.map((entry) => entry.label)).toEqual([
      'Sob consulta',
      'Não atende',
      'Horário diferente: 09:00–12:00',
      'Não atende',
      'Férias',
    ]);
    expect(list[3]?.detail).toBe('Feriado');
    expect(list[1]?.detail).toBe('das 09:00 às 12:00');
  });

  it('shows a period by its first and last day', () => {
    expect(list[4]?.to).toBe('2027-02-10');
    expect(entryDays(at(list, 4))).toBe('01/02 a 10/02');
    expect(entryDays(at(list, 0))).toBe('05/01');
  });

  it('keeps a period that is still running today', () => {
    const now = mergeDates({ timeOffs, exceptions, timezone: TZ, today: '2027-02-10' });
    expect(now.map((entry) => entry.ref)).toEqual(['v']);
  });
});
