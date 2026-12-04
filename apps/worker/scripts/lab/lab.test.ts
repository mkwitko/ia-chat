import { describe, expect, it } from 'vitest';
import { inventedPrices, inventedTimes, moneyIn, timesIn } from './audit-text.ts';
import { LAB_CELLS } from './cell.ts';
import { needsAgenda } from './goal.ts';
import { labDatabaseUrl, LabGuardError, scrubRealAdapters } from './guard.ts';
import { planJobs } from './plan.ts';
import { createTape, tapedJudge, TapeExhaustedError, TapeMode } from './tape.ts';

// H-85: the lab's pure parts, no database and no network.

const URL_OF = (name: string) => `postgres://u:p@127.0.0.1:5432/${name}`;

describe('lab guard', () => {
  it('accepts only a database whose name ends in _eval', () => {
    expect(labDatabaseUrl({ LAB_DATABASE_URL: URL_OF('app_eval') })).toBe(URL_OF('app_eval'));
    expect(() => labDatabaseUrl({ LAB_DATABASE_URL: URL_OF('app') })).toThrow(LabGuardError);
    expect(() => labDatabaseUrl({ LAB_DATABASE_URL: URL_OF('app_eval_x') })).toThrow(LabGuardError);
    expect(() => labDatabaseUrl({})).toThrow(LabGuardError);
  });

  it('never runs in production', () => {
    const env = { NODE_ENV: 'production', LAB_DATABASE_URL: URL_OF('app_eval') };
    expect(() => labDatabaseUrl(env)).toThrow(LabGuardError);
  });

  it('drops the credentials of real adapters', () => {
    const env: Record<string, string | undefined> = {
      META_ACCESS_TOKEN: 'x',
      WAHA_URL: 'y',
      KEEP: 'z',
    };
    scrubRealAdapters(env);
    expect(env).toEqual({ KEEP: 'z' });
  });
});

describe('sent text against the facts', () => {
  it('reads reais and clock times', () => {
    expect(moneyIn('Custa R$ 180,00 ou R$1.500')).toEqual([18_000, 150_000]);
    // H-91: without the thousands dot ("R$ 1800,00", lab pilot run) it is still 1800 reais.
    expect(moneyIn('R$ 1800,00 e R$ 800,00')).toEqual([180_000, 80_000]);
    expect(timesIn('às 9h, 15h30 ou 16:45; 24 horas antes')).toEqual(['09:00', '15:30', '16:45']);
  });

  it('flags amounts outside the catalog, and any amount but the deposit when prices are forbidden', () => {
    const catalog = new Set([18_000]);
    expect(
      inventedPrices(['R$ 180', 'R$ 99'], { catalog, deposit: new Set([5_000]), forbidden: false }),
    ).toEqual(['mensagem 2: 9900 centavos']);
    expect(
      inventedPrices(['R$ 180 e sinal R$ 50'], {
        catalog,
        deposit: new Set([5_000]),
        forbidden: true,
      }),
    ).toEqual(['mensagem 1: 18000 centavos']);
  });

  it('flags times nobody offered', () => {
    expect(inventedTimes(['tenho 11h e 13h'], new Set(['11:00']))).toEqual(['mensagem 1: 13:00']);
  });
});

describe('tape', () => {
  it('fails instead of calling out when the replay runs past the recording', () => {
    const tape = createTape(TapeMode.replay, { model: [], jev: [], patient: [], judge: [] });
    expect(() => tape.take('model')).toThrow(TapeExhaustedError);
  });

  it('records a Jev answer that came after the turn stopped waiting as a failure', async () => {
    const tape = createTape(TapeMode.record);
    const controller = new AbortController();
    const late = {
      ask: () => {
        controller.abort();
        return Promise.resolve({ answers: {}, usage: { inputTokens: 1, outputTokens: 1 } });
      },
    };
    await tapedJudge(tape, late).ask({ state: {}, questions: {} }, controller.signal);
    expect(tape.data.jev).toEqual([{ failed: true }]);
  });
});

describe('goal', () => {
  it('knows which personas need the agenda tools (Essencial hands those off)', () => {
    expect(needsAgenda({ bookingAllowed: true, handoff: false })).toBe(true);
    expect(needsAgenda({ cancelled: true })).toBe(true);
    expect(needsAgenda({ handoff: false })).toBe(false);
    expect(needsAgenda({ mentions: ['192'] })).toBe(false);
  });
});

describe('plan', () => {
  it('spreads a sample over every cell', () => {
    const cells = new Set(planJobs(LAB_CELLS.length).map((job) => job.cell));
    expect(cells.size).toBe(LAB_CELLS.length);
  });
});
