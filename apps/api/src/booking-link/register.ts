import { bookingLinkText, bookingUrl } from '@app/core';
import { bookingLinkFor } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import type { ApiEnv } from '../env.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, tenantOf } from '../setup/guarded.ts';
import { registerBookingLinkPublicRoutes } from './public-routes.ts';

// H-83 (spec 10, "Cliente" and "Conversa"): "Link para marcar" makes (or reuses) the client's
// personal booking link and returns it with the text to paste. Only ids go to the audit log.
// POST /api/customers/:id/booking-link -> { url, text }

const PATH = '/api/customers/:id/booking-link';
const ENTITY = 'booking_link';
const TRAILING_SLASH = /\/$/;
const params = z.object({ id: z.uuid() });

interface LinkConfig {
  webOrigin: string;
  key: string | undefined;
}

export function registerBookingLink(
  app: FastifyInstance,
  env: Pick<ApiEnv, 'META_TOKEN_KEY' | 'WEB_ORIGIN'>,
): void {
  const config = { webOrigin: env.WEB_ORIGIN.replace(TRAILING_SLASH, ''), key: env.META_TOKEN_KEY };
  const guard = { preHandler: requireTenant(Permission.agendaBook) };
  app.post(PATH, guard, (request, reply) => makeLink(request, reply, config));
  registerBookingLinkPublicRoutes(app);
}

async function makeLink(request: FastifyRequest, reply: FastifyReply, config: LinkConfig) {
  const id = params.safeParse(request.params);
  if (!id.success) return notFound(reply);
  const tenant = tenantOf(request);
  const contactId = id.data.id;
  const made = await tenant.withTenant(async (tx) => {
    if (!(await tx.contact.findUnique({ where: { id: contactId }, select: { id: true } })))
      return null;
    const token = await bookingLinkFor(tx, {
      tenantId: tenant.tenantId,
      contactId,
      now: new Date(),
      key: config.key,
    });
    await audit(tx, tenant, { entity: ENTITY, entityId: contactId, action: AuditAction.create });
    const { name } = await tx.tenant.findUniqueOrThrow({
      where: { id: tenant.tenantId },
      select: { name: true },
    });
    return { token, name };
  });
  if (!made) return notFound(reply);
  const url = bookingUrl(config.webOrigin, made.token);
  return { url, text: bookingLinkText(made.name, url) };
}
