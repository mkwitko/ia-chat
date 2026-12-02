import { describe, expect, it } from 'vitest';
import { CHART_DAYS, chartDays, chartStart, totalOf } from './agenda-chart-model';

const TZ = 'America/Sao_Paulo';

describe('chartDays', () => {
  it('counts each day by outcome, leaving cancelled out', () => {
    const start = chartStart('2026-12-08');
    expect(start).toBe('2026-12-02');
    const days = chartDays(
      [
        { startsAt: '2026-12-02T12:00:00Z', status: 'completed' },
        { startsAt: '2026-12-02T13:00:00Z', status: 'no_show' },
        { startsAt: '2026-12-02T14:00:00Z', status: 'cancelled' },
        { startsAt: '2026-12-10T14:00:00Z', status: 'scheduled' },
        // 01:00 UTC on the 3rd is still the 2nd in São Paulo.
        { startsAt: '2026-12-03T01:00:00Z', status: 'confirmed' },
        { startsAt: '2026-11-30T12:00:00Z', status: 'completed' },
      ],
      start,
      TZ,
    );
    expect(days).toHaveLength(CHART_DAYS);
    expect(days[0]).toEqual({ day: '2026-12-02', attended: 1, noShow: 1, open: 1 });
    expect(days[8]?.open).toBe(1);
    expect(days.reduce((sum, d) => sum + totalOf(d), 0)).toBe(4);
  });
});
