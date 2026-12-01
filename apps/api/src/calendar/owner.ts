import type { CalendarOwner } from '@app/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { ErrorCode, HttpStatus } from '../http.ts';
import { tenantOf } from '../setup/guarded.ts';

// H-45: each professional connects their own Google Calendar. The panel names them in
// `?profissional=`; without it, the first professional (a one-professional business never sends it).

export const PROFESSIONAL_PARAM = 'profissional';
const ownerQuery = z.object({ [PROFESSIONAL_PARAM]: z.uuid().optional() });

/** The professional whose Google the request is about; null when not one of this tenant's (RLS). */
export async function ownerOf(request: FastifyRequest): Promise<CalendarOwner | null> {
  const query = ownerQuery.safeParse(request.query);
  if (!query.success) return null;
  const asked = query.data[PROFESSIONAL_PARAM];
  const tenant = tenantOf(request);
  const row = await tenant.withTenant((tx) =>
    tx.professional.findFirst({
      where: asked ? { id: asked } : {},
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    }),
  );
  return row ? { tenantId: tenant.tenantId, professionalId: row.id } : null;
}

export const ownerMissing = (reply: FastifyReply) =>
  reply.code(HttpStatus.notFound).send({ error: ErrorCode.notFound });

/** The unique key of one professional's integration. */
export const integrationOf = ({ tenantId, professionalId }: CalendarOwner) => ({
  tenantId_professionalId: { tenantId, professionalId },
});
