import http from 'node:http';
import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import type { InboxHub } from './inbox-hub.ts';
import { registerEventsRoute, EVENTS_PATH } from './events-route.ts';

// H-111: the stream is announced (headers) only once LISTEN is active, so a client that reacts
// to the open stream can never miss the change it caused. Fictitious ids.

vi.mock('../auth/tenant-guard.ts', () => ({
  requireTenant: () => (request: { tenant?: unknown }) => {
    request.tenant = { tenantId: 'tenant-a' };
    return Promise.resolve();
  },
}));

const WAIT_MS = 150;

describe('events route readiness', () => {
  it('sends no response headers before the hub subscription is ready', async () => {
    const ready = Promise.withResolvers<undefined>();
    const hub: InboxHub = {
      subscribe: async () => {
        await ready.promise;
        return () => undefined;
      },
      dispatch: () => undefined,
      close: () => Promise.resolve(),
    };
    const app = Fastify();
    registerEventsRoute(app, hub);
    const baseUrl = await app.listen({ port: 0, host: '127.0.0.1' });
    const opened = { value: false };
    const request = http.get(`${baseUrl}${EVENTS_PATH}`, () => {
      opened.value = true;
    });
    await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
    expect(opened.value).toBe(false);
    ready.resolve(undefined);
    await vi.waitFor(() => {
      expect(opened.value).toBe(true);
    });
    request.destroy();
    await app.close();
  });
});
