import { activeDiagnoses, localDayRange, operatorDiagnoses, type DiagnosisRow } from '@app/db';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { requireTenant } from '../auth/tenant-guard.ts';
import { requireOperator } from '../operator/operator-guard.ts';
import { tenantOf } from '../setup/guarded.ts';

// H-175, H-176. The professional sees their own active findings (as notices in the panel); the
// operator sees which tenants have which kinds and how many (RN-35: counts and kinds, no detail,
// no appointment, nothing a tenant wrote). Read-only: nothing here changes a finding.

const PATH = '/api/diagnoses';
const OPERATOR_PATH = '/api/operator/diagnoses';

/** The only fields of a divergence's detail the panel needs: which one, and where to open it. */
const divergenceDetail = z.object({
  code: z.string(),
  appointmentId: z.string(),
  startsAt: z.string(),
});

export interface DiagnosisView {
  id: string;
  kind: DiagnosisRow['kind'];
  severity: DiagnosisRow['severity'];
  firstSeenAt: Date;
  lastSeenAt: Date;
  /** Calendar divergences: which one (`event_missing`, `time_moved`...). */
  code: string | null;
  appointmentId: string | null;
  /** The appointment's day in the clinic's time zone (`YYYY-MM-DD`): where "Abrir na agenda" goes. */
  day: string | null;
}

export function viewOf(row: DiagnosisRow, timezone: string): DiagnosisView {
  const detail = divergenceDetail.safeParse(row.detail);
  const { id, kind, severity, firstSeenAt, lastSeenAt } = row;
  return {
    id,
    kind,
    severity,
    firstSeenAt,
    lastSeenAt,
    code: detail.success ? detail.data.code : null,
    appointmentId: detail.success ? detail.data.appointmentId : null,
    day: detail.success ? localDayRange(new Date(detail.data.startsAt), timezone).day : null,
  };
}

export function registerDiagnosisRoutes(app: FastifyInstance): void {
  app.get(PATH, { preHandler: requireTenant() }, mine);
  app.get(OPERATOR_PATH, { preHandler: requireOperator }, everyone);
}

async function mine(request: FastifyRequest) {
  const tenant = tenantOf(request);
  return tenant.withTenant(async (tx) => {
    const { timezone } = await tx.tenant.findUniqueOrThrow({
      where: { id: tenant.tenantId },
      select: { timezone: true },
    });
    const rows = await activeDiagnoses(tx);
    return { items: rows.map((row) => viewOf(row, timezone)) };
  });
}

async function everyone(request: FastifyRequest) {
  return { items: await operatorDiagnoses(request.server.db) };
}
