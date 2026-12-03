import { REFERRAL_DISCOUNT_PERCENT, sameHolder, type PlanId } from '@app/core';
import { ReferralState, type Db } from '@app/db';

// H-74 / H-75: the referred business's side of the referral reward, decided when it subscribes.

/** Not paid yet: the discount still applies to the first month. */
const BEFORE_FIRST_PAYMENT: ReadonlySet<ReferralState> = new Set([
  ReferralState.signed_up,
  ReferralState.activated,
]);

export interface ReferredRow {
  id: string;
  document: string | null;
  referredByTenantId: string | null;
  referralState: ReferralState | null;
}

/**
 * The percentage of the chosen plan (0 when there is none). The same holder as the referrer (same
 * CPF/CNPJ or CNPJ root) earns nothing, and the referral is marked ineligible for good. Tenants is
 * a platform table: reading the referrer's document needs no tenant context, and it never leaves here.
 */
export async function referralPercent(db: Db, row: ReferredRow, plan: PlanId): Promise<number> {
  const { referredByTenantId, referralState } = row;
  if (!referredByTenantId || !referralState || !BEFORE_FIRST_PAYMENT.has(referralState)) return 0;
  const referrer = await db.client.tenant.findUnique({
    where: { id: referredByTenantId },
    select: { document: true },
  });
  if (referrer && !sameHolder(referrer.document, row.document))
    return REFERRAL_DISCOUNT_PERCENT[plan];
  await db.client.tenant.update({
    where: { id: row.id },
    data: { referralState: ReferralState.ineligible },
  });
  return 0;
}
