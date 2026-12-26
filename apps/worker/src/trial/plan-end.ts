import { TenantStatus, type Db } from '@app/db';

/**
 * H-169: a courtesy plan (released by the operator for N months) stops holding at its end date.
 * The account becomes restricted (the fixed away message flow, no model); it is never charged. H-242:
 * the owner's choice of autonomy stays, so renewing the plan turns the assistant on as it was. Accounts with an Asaas subscription are the billing
 * ladder's, so they are left alone. One conditional update: a repeated sweep does nothing.
 * Returns how many accounts were restricted.
 */
export async function sweepPlanEnds(deps: {
  db: Db;
  now: Date;
  /** Tests: limits the sweep to one tenant (the dev database holds thousands). */
  onlyTenantId?: string;
}): Promise<number> {
  const { count } = await deps.db.client.tenant.updateMany({
    where: {
      status: TenantStatus.active,
      billingSubscriptionId: null,
      planEndsAt: { lte: deps.now },
      ...(deps.onlyTenantId ? { id: deps.onlyTenantId } : {}),
    },
    data: { status: TenantStatus.restricted },
  });
  return count;
}
