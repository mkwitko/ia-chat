import { tenantOf } from '../setup/guarded.ts';
import type { FastifyReply, FastifyRequest } from 'fastify';

type Handler = (request: FastifyRequest, reply: FastifyReply) => unknown;

/** The last call of each tenant still running. */
const running = new Map<string, Promise<unknown>>();

/**
 * Calls that create something at Asaas run one after the other for a tenant: the second click waits
 * and then reads what the first one saved, instead of charging twice.
 * ponytail: in memory, one API instance (as the rate limiters); a database lock with a second one.
 */
export function oneAtATime(handler: Handler): Handler {
  return async (request, reply) => {
    const { tenantId } = tenantOf(request);
    const before = running.get(tenantId) ?? Promise.resolve();
    const mine = before.then(() => handler(request, reply));
    const settled = mine.catch(() => undefined);
    running.set(tenantId, settled);
    try {
      return await mine;
    } finally {
      if (running.get(tenantId) === settled) running.delete(tenantId);
    }
  };
}
