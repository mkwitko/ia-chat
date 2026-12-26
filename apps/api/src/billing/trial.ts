import { OnboardingStep, StepStatus, trialEnd } from '@app/core';
import { TenantStatus, type Tx } from '@app/db';
import type { TenantContext } from '../auth/tenant-guard.ts';
import { completeStep } from '../onboarding/progress.ts';
import { audit, AuditAction } from '../setup/audit.ts';

const ENTITY = 'trial';

/**
 * H-266 (owner, 26/12/2026): turning the assistant on for the first time starts the 7 free days.
 * Nothing is charged and no card is asked. The claim is conditional: a second tap starts nothing.
 */
export async function startTrial(tx: Tx, tenant: TenantContext, now: Date): Promise<void> {
  const { tenantId } = tenant;
  const trialEndsAt = trialEnd(now);
  const { count } = await tx.tenant.updateMany({
    where: { id: tenantId, status: TenantStatus.setup, trialEndsAt: null },
    data: { status: TenantStatus.trial, trialEndsAt },
  });
  if (count === 0) return;
  const step = { tenantId, step: OnboardingStep.activation, status: StepStatus.done };
  await completeStep(tx, step);
  const after = { trialEndsAt: trialEndsAt.toISOString() };
  await audit(tx, tenant, {
    entity: ENTITY,
    entityId: tenantId,
    action: AuditAction.create,
    after,
  });
}
