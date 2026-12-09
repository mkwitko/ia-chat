import { describe, expect, it } from 'vitest';
import { InsightQuery, type InsightRow } from './insights-api';
import { InsightCopy, rowLabel } from './insights-copy';

const line = (row: Partial<InsightRow>): InsightRow => ({
  group: '',
  key: 'booked',
  label: null,
  count: 2,
  of: null,
  percent: null,
  ...row,
});

describe('insight answers in words (H-133)', () => {
  it('shows a share only when the API sent one', () => {
    expect(InsightCopy.share(line({ of: 3 }))).toBe('2 de 3');
    expect(InsightCopy.share(line({ of: 6, percent: 33 }))).toBe('2 de 6 (33%)');
    expect(InsightCopy.share(line({}))).toBe('2');
  });

  it('names stages, weekdays with periods, origins and days', () => {
    const { abandonmentByStage, occupancyByDayPeriod, bookingsBySource, emptySlotsNextWeek } =
      InsightQuery;
    expect(rowLabel(abandonmentByStage, line({ key: 'interest' }))).toBe('Perguntou o preço');
    expect(rowLabel(occupancyByDayPeriod, line({ group: '6', key: 'morning' }))).toBe(
      'Sábado de manhã',
    );
    expect(rowLabel(bookingsBySource, line({ group: 'origin', key: 'referral' }))).toBe(
      'Veio por indicação',
    );
    expect(rowLabel(emptySlotsNextWeek, line({ key: '2027-01-18' }))).toMatch(/18\/01/);
  });

  it('uses the account name of a service as it is', () => {
    expect(rowLabel(InsightQuery.leadsByService, line({ label: 'Sessão' }))).toBe('Sessão');
  });
});
