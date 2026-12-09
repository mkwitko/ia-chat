import { AlertEvent, type Alert } from '@app/observability';
import { pruneToolCalls, syncDiagnoses, TenantStatus, type Db } from '@app/db';
import type { Deliver } from '../notify/push.ts';
import { collectMetrics } from './collect.ts';
import { detectFindings, HEALTH_KINDS } from './detect.ts';
import { notifyOpened } from './notice.ts';

// H-175: every hour, for each tenant whose assistant answers patients, today's numbers against the
// tenant's own previous week. No AI, no message content. The only things it ever does are to store
// a finding and push the professional once: nothing is re-sent, retried or changed for the patient.

const LIVE: TenantStatus[] = [TenantStatus.trial, TenantStatus.active];

export interface DiagnosisSweepDeps {
  db: Db;
  deliver: Deliver;
  alert: Alert;
  /** Tests and one-off runs: only this tenant. */
  onlyTenantId?: string;
}

export interface DiagnosisSweepResult {
  tenants: number;
  findings: number;
  failed: number;
}

async function diagnoseTenant(deps: DiagnosisSweepDeps, tenantId: string, now: Date) {
  const { db } = deps;
  const metrics = await db.withTenant(tenantId, (tx) => collectMetrics(tx, now));
  const findings = detectFindings(metrics);
  await db.withTenant(tenantId, (tx) =>
    syncDiagnoses(tx, { tenantId, kinds: HEALTH_KINDS, findings, now }),
  );
  await notifyOpened(deps, { tenantId, now });
  await pruneToolCalls(db, { tenantId, now });
  return findings.length;
}

export async function sweepDiagnoses(
  deps: DiagnosisSweepDeps,
  now: Date = new Date(),
): Promise<DiagnosisSweepResult> {
  const tenants = await deps.db.client.tenant.findMany({
    where: { status: { in: LIVE }, ...(deps.onlyTenantId ? { id: deps.onlyTenantId } : {}) },
    select: { id: true },
  });
  const result: DiagnosisSweepResult = { tenants: tenants.length, findings: 0, failed: 0 };
  for (const { id } of tenants) {
    try {
      result.findings += await diagnoseTenant(deps, id, now);
    } catch (error) {
      // One tenant's failure never stops the others.
      result.failed += 1;
      deps.alert(AlertEvent.jobFailed, { tenantId: id }, error);
    }
  }
  return result;
}
