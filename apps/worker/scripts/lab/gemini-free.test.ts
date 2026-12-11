import { geminiFreeRoutes, Provider, Task } from '@app/ai';
import { describe, expect, it } from 'vitest';
import { recordId } from './fidelity/battery.ts';
import { labRoutes, useGeminiFree } from './free.ts';
import {
  freeLimits,
  GEMINI_FREE_MODEL,
  nextSlot,
  pendingOf,
  spacingMs,
  stopReason,
} from './gemini-free.ts';
import { RunSource } from './record.ts';

const limits = freeLimits({});

describe('freeLimits', () => {
  it('defaults to gemini-3.1-flash-lite and reads env overrides', () => {
    expect(limits).toEqual({ model: GEMINI_FREE_MODEL, rpm: 15, dailyRequests: 500 });
    const env = { GEMINI_FREE_MODEL: 'x', GEMINI_FREE_RPM: '5', GEMINI_FREE_DAILY_REQUESTS: '9' };
    expect(freeLimits(env)).toEqual({ model: 'x', rpm: 5, dailyRequests: 9 });
    expect(freeLimits({ GEMINI_FREE_RPM: 'nope' }).rpm).toBe(15);
  });
});

describe('pacing', () => {
  it('spaces calls under 80% of the per-minute limit', () => {
    expect(spacingMs(15)).toBe(5000);
  });

  it('makes a burst queue one slot apart', () => {
    const spacing = spacingMs(15);
    const first = nextSlot(1000, 0, spacing);
    const second = nextSlot(1000, first.slotAt, spacing);
    expect([first.waitMs, second.waitMs]).toEqual([0, spacing]);
    expect(nextSlot(99_000, second.slotAt, spacing).waitMs).toBe(0);
  });
});

describe('daily cap', () => {
  it('stops while one more scenario still fits in the day', () => {
    expect(stopReason(0, limits)).toBeNull();
    expect(stopReason(455, limits)).toBeNull();
    expect(stopReason(456, limits)).toContain('456 de 500');
    expect(stopReason(500, limits)).not.toBeNull();
  });
});

describe('resume', () => {
  it('skips the executions already in --out', () => {
    const id = (scenario: string, repeat: number) =>
      recordId({ scenario, source: RunSource.live, model: 'google/m', repeat });
    const done = new Set([id('a', 1), id('b', 1)]);
    const all = [id('a', 1), id('b', 1), id('c', 1), id('a', 2)];
    expect(pendingOf(all, (item) => item, done)).toEqual([id('c', 1), id('a', 2)]);
  });
});

describe('route selection', () => {
  it('puts every task on one Gemini model, never the production routes', () => {
    const routes = geminiFreeRoutes(GEMINI_FREE_MODEL);
    for (const task of Object.values(Task))
      expect(routes[task].primary).toEqual({ provider: Provider.google, model: GEMINI_FREE_MODEL });
    expect(routes[Task.labJudge].fallback).toBeUndefined();
  });

  it('is chosen only after --free-gemini, which also drops Jev', () => {
    const env: Record<string, string | undefined> = { TYPESAFE_API_KEY: 'k' };
    expect(labRoutes({})[Task.conversation].primary.provider).not.toBe(Provider.google);
    useGeminiFree(env);
    expect(env.TYPESAFE_API_KEY).toBeUndefined();
    expect(labRoutes({})[Task.conversation].primary.model).toBe(GEMINI_FREE_MODEL);
  });
});
