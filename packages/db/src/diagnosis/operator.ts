import { DiagnosisKind, DiagnosisSeverity, TenantStatus } from '../../generated/prisma/enums.ts';
import type { Db } from '../index.ts';
import { activeDiagnoses } from './store.ts';

// RN-35, H-175: what the operator sees of the findings: which tenant, which kind, how many and
// since when. Never the detail, an appointment id or anything a tenant wrote.

export interface OperatorDiagnosis {
  tenantId: string;
  tenantName: string;
  kind: DiagnosisKind;
  severity: DiagnosisSeverity;
  count: number;
  firstSeenAt: Date;
  lastSeenAt: Date;
}

/**
 * `tenants.active_diagnoses` says who has a finding, so a tenant without one costs nothing; each of
 * the others is read inside its own withTenant, so RLS stays on.
 */
export async function operatorDiagnoses(db: Db): Promise<OperatorDiagnosis[]> {
  const tenants = await db.client.tenant.findMany({
    where: { activeDiagnoses: { gt: 0 }, status: { not: TenantStatus.cancelled } },
    select: { id: true, name: true },
  });
  const rows: OperatorDiagnosis[] = [];
  for (const tenant of tenants) {
    const active = await db.withTenant(tenant.id, (tx) => activeDiagnoses(tx));
    for (const kind of new Set(active.map((row) => row.kind))) {
      const ofKind = active.filter((row) => row.kind === kind);
      rows.push({
        tenantId: tenant.id,
        tenantName: tenant.name,
        kind,
        severity: ofKind.some((row) => row.severity === DiagnosisSeverity.critical)
          ? DiagnosisSeverity.critical
          : DiagnosisSeverity.warning,
        count: ofKind.length,
        firstSeenAt: new Date(Math.min(...ofKind.map((row) => row.firstSeenAt.getTime()))),
        lastSeenAt: new Date(Math.max(...ofKind.map((row) => row.lastSeenAt.getTime()))),
      });
    }
  }
  return rows;
}
