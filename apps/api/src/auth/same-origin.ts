import type { FastifyInstance } from 'fastify';
import { ErrorCode, HttpStatus } from '../http.ts';

// The session cookie is SameSite=Lax, which still lets a page on a sibling subdomain (the public
// site) fire a request with it. A browser always sends Origin on a write: with a session, it must be
// the panel. Public forms and webhooks carry no session and are not touched.

const READS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

export function requireSameOrigin(app: FastifyInstance, webOrigin: string): void {
  const panel = new URL(webOrigin).origin;
  app.addHook('onRequest', async (request, reply) => {
    const { origin, cookie } = request.headers;
    if (READS.has(request.method) || !cookie || !origin || origin === panel) return;
    await reply.code(HttpStatus.forbidden).send({ error: ErrorCode.forbidden });
  });
}
