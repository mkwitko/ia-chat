import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SKELETON_DELAY_MS, startDelay } from './use-delayed-flag';

describe('startDelay', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('fires only after the delay', () => {
    const onElapsed = vi.fn();
    startDelay(SKELETON_DELAY_MS, onElapsed);
    vi.advanceTimersByTime(SKELETON_DELAY_MS - 1);
    expect(onElapsed).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onElapsed).toHaveBeenCalledOnce();
  });

  it('never fires when cancelled first (the data arrived fast)', () => {
    const onElapsed = vi.fn();
    const cancel = startDelay(SKELETON_DELAY_MS, onElapsed);
    cancel();
    vi.advanceTimersByTime(SKELETON_DELAY_MS * 2);
    expect(onElapsed).not.toHaveBeenCalled();
  });
});
