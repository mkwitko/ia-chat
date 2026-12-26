import { daysOverdue, overdueEmail, overdueStage, type OverdueStage } from '@app/core';
import { TenantStatus } from '@app/db';
import { ownerEmail } from '../trial/owner-email.ts';
import { AlertEvent } from '@app/observability';
import type { BillingDeps, BillingResult } from './types.ts';

const NOTICE_FAILED = 'billing_notice';

type Counts = Pick<BillingResult, 'noticed' | 'restricted'>;

interface LateTenant {
  id: string;
  status: TenantStatus;
  billingNoticeStep: number;
  billingInvoiceUrl: string | null;
}

/** Sends the notice of this stage once: the claim is one conditional update. */
async function notify(
  deps: BillingDeps,
  tenant: LateTenant,
  stage: OverdueStage,
): Promise<boolean> {
  if (stage.notice <= tenant.billingNoticeStep) return false;
  const claimed = await deps.db.client.tenant.updateMany({
    where: { id: tenant.id, billingNoticeStep: { lt: stage.notice } },
    data: { billingNoticeStep: stage.notice },
  });
  const to = claimed.count > 0 ? await ownerEmail(deps.db, tenant.id) : null;
  if (!to) return false;
  const { billingInvoiceUrl: invoiceUrl } = tenant;
  try {
    await deps.email.send(overdueEmail({ to, stage, panelUrl: deps.panelUrl, invoiceUrl }));
    return true;
  } catch (error) {
    // Given back: tomorrow's run sends it. One e-mail that fails never stops the other tenants.
    await deps.db.client.tenant.updateMany({
      where: { id: tenant.id, billingNoticeStep: stage.notice },
      data: { billingNoticeStep: tenant.billingNoticeStep },
    });
    deps.alert(AlertEvent.jobFailed, { tenantId: tenant.id, code: NOTICE_FAILED }, error);
    return false;
  }
}

/**
 * H-242: an account that never went live has nothing to restrict. `setup` is silent; `restricted`
 * answers patients with the waiting message, so the late setup fee used to turn the replies on.
 */
const NOT_RESTRICTABLE: ReadonlySet<TenantStatus> = new Set([
  TenantStatus.setup,
  TenantStatus.restricted,
]);

/**
 * Overdue ladder (spec 05): first notice, second notice 3 days later, restricted mode at 7 days
 * from the due date. Each step runs once.
 */
export async function climbLadder(deps: BillingDeps): Promise<Counts> {
  const counts: Counts = { noticed: 0, restricted: 0 };
  const late = await deps.db.client.tenant.findMany({
    where: {
      billingOverdueSince: { not: null },
      status: { not: TenantStatus.cancelled },
      ...(deps.onlyTenantId ? { id: deps.onlyTenantId } : {}),
    },
    select: {
      id: true,
      status: true,
      billingOverdueSince: true,
      billingNoticeStep: true,
      billingInvoiceUrl: true,
    },
  });
  for (const tenant of late) {
    if (!tenant.billingOverdueSince) continue;
    const stage = overdueStage(daysOverdue(tenant.billingOverdueSince, deps.now));
    if (await notify(deps, tenant, stage)) counts.noticed += 1;
    if (!stage.restrict || NOT_RESTRICTABLE.has(tenant.status)) continue;
    await deps.db.client.tenant.update({
      where: { id: tenant.id },
      data: { status: TenantStatus.restricted },
    });
    counts.restricted += 1;
  }
  return counts;
}
