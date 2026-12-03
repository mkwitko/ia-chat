import { ReferralState, type Db } from '@app/db';

// H-76: the code a visitor brought from a business's link (?ref= on the site, kept with the
// waitlist request) follows them into the account the operator's invite opens. Attribution only:
// nothing here, or anywhere, writes to the referred person (a test checks the imports).

export interface NewAccount {
  tenantId: string;
  /** The new user's address and the invite's; the waitlist request may have used either. */
  emails: readonly (string | null)[];
}

/**
 * Links the new business to the one whose code is on its waitlist request (the earliest, if both
 * addresses asked). An unknown code, or the business itself, links nothing. Returns the referrer id.
 */
export async function linkReferral(db: Db, account: NewAccount): Promise<string | null> {
  const emails = account.emails.filter((email) => email !== null).map((e) => e.toLowerCase());
  const request = await db.client.waitlistEntry.findFirst({
    where: { email: { in: emails }, referralCode: { not: null } },
    orderBy: { createdAt: 'asc' },
    select: { referralCode: true },
  });
  if (!request?.referralCode) return null;
  const referrer = await db.client.tenant.findUnique({
    where: { referralCode: request.referralCode },
    select: { id: true },
  });
  if (!referrer || referrer.id === account.tenantId) return null;
  await db.client.tenant.update({
    where: { id: account.tenantId },
    data: { referredByTenantId: referrer.id, referralState: ReferralState.signed_up },
  });
  return referrer.id;
}
