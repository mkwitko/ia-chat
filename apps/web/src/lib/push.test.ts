import { afterEach, expect, it, vi } from 'vitest';
import { subscribeBrowser } from './push';

// 28/12/2026: a phone with permission granted could not subscribe and the panel blamed the internet.

const capture = vi.hoisted(() => vi.fn());
vi.mock('@sentry/react', () => ({ captureException: capture }));
afterEach(() => {
  vi.unstubAllGlobals();
  capture.mockClear();
});

const OPTIONS = { userVisibleOnly: true };
const REFUSED = new Error('Registration failed - push service error');

function browser(subscribe: () => Promise<unknown>) {
  const unsubscribe = vi.fn(() => Promise.resolve(true));
  const register = vi.fn(() => Promise.resolve());
  const pushManager = { subscribe, getSubscription: () => Promise.resolve({ unsubscribe }) };
  const ready = Promise.resolve({ pushManager, unregister: () => Promise.resolve(true) });
  vi.stubGlobal('navigator', { serviceWorker: { ready, register } });
  return { unsubscribe, register };
}

it('drops the stale subscription and worker, then subscribes', async () => {
  const subscribe = vi.fn().mockRejectedValueOnce(REFUSED).mockResolvedValueOnce('nova');
  const { unsubscribe, register } = browser(subscribe);
  expect(await subscribeBrowser(OPTIONS)).toBe('nova');
  expect(unsubscribe).toHaveBeenCalledOnce();
  expect(register).toHaveBeenCalledOnce();
  expect(capture).not.toHaveBeenCalled();
});

it('reports the reason when the browser refuses twice', async () => {
  browser(vi.fn().mockRejectedValue(REFUSED));
  await expect(subscribeBrowser(OPTIONS)).rejects.toThrow(REFUSED);
  expect(capture).toHaveBeenCalledWith(REFUSED);
});
