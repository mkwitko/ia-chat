import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { retryDelay, shouldRetry } from './query';

describe('query retries', () => {
  it('waits and asks again on 429, but not on other 4xx', () => {
    expect(shouldRetry(0, new ApiError(429))).toBe(true);
    expect(shouldRetry(2, new ApiError(429))).toBe(true);
    expect(shouldRetry(3, new ApiError(429))).toBe(false);
    expect(shouldRetry(0, new ApiError(404))).toBe(false);
    expect(shouldRetry(0, new ApiError(503))).toBe(true);
  });

  it('backs off by doubling, capped', () => {
    expect(retryDelay(0)).toBe(500);
    expect(retryDelay(1)).toBe(1000);
    expect(retryDelay(10)).toBe(8000);
  });
});
