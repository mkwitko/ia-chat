import {
  REFERRAL_DEFAULT_SITE,
  REFERRAL_DISCOUNT_PERCENT,
  SELLABLE_PLANS,
  newReferralCode,
  referralLink,
} from '@app/core';
import { ReferralState, type Db, type Tx } from '@app/db';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { tenantOf } from '../setup/guarded.ts';

// M-11 (spec 11, "Modelo de indicação"): this business's code and link, how many waitlist
// sign-ups came with the code, the discount table (H-74), the businesses that opened an account
// with it (name and state only, H-76) and the credits earned and applied. The owner shares the
// link by their own means. This module only reads and counts: it never sends a message to anyone
// (there is a test for that).

const PATH = '/api/growth/referral';

export interface ReferralDeps {
  /** SITE_ORIGIN; the public site when not configured. */
  siteOrigin: string | undefined;
}

export function registerReferralRoutes(app: FastifyInstance, deps: ReferralDeps): void {
  const origin = deps.siteOrigin ?? REFERRAL_DEFAULT_SITE;
  app.get(PATH, { preHandler: requireTenant(Permission.assistantManage) }, (request) =>
    readReferral(request, origin),
  );
}

async function readReferral(request: FastifyRequest, siteOrigin: string) {
  const tenant = tenantOf(request);
  const view = await tenant.withTenant(async (tx) => {
    const code = await codeOf(tx, tenant.tenantId);
    const signups = await tx.waitlistEntry.count({ where: { referralCode: code } });
    const applied = await tx.referralCredit.findMany({
      orderBy: { dueDate: 'asc' },
      select: { dueDate: true, percent: true, discountCents: true },
    });
    return { code, link: referralLink(siteOrigin, code), signups, applied };
  });
  const referrals = await referredBy(request.server.db, tenant.tenantId);
  const earned = referrals.filter((r) => r.state === ReferralState.subscribed).length;
  return {
    ...view,
    discounts: SELLABLE_PLANS.map((plan) => ({ plan, percent: REFERRAL_DISCOUNT_PERCENT[plan] })),
    referrals,
    credits: { earned, applied: view.applied.length, waiting: earned - view.applied.length },
  };
}

/**
 * The businesses this one referred (tenants is a platform table, read without a tenant context):
 * their name and how far they went, nothing else about them.
 */
const referredBy = async (db: Db, tenantId: string) =>
  (
    await db.client.tenant.findMany({
      where: { referredByTenantId: tenantId },
      orderBy: { createdAt: 'desc' },
      select: { name: true, referralState: true, referralPercent: true, createdAt: true },
    })
  ).map((row) => ({
    name: row.name,
    state: row.referralState ?? ReferralState.signed_up,
    percent: row.referralPercent,
    since: row.createdAt,
  }));

/** The business's code, created on first use (the unique index guards the rare repeat). */
async function codeOf(tx: Tx, tenantId: string): Promise<string> {
  const { referralCode } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { referralCode: true },
  });
  if (referralCode) return referralCode;
  const code = newReferralCode();
  await tx.tenant.update({ where: { id: tenantId }, data: { referralCode: code } });
  return code;
}
