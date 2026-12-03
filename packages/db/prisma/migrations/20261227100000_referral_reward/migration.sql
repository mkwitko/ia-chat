-- H-74 to H-76: the referral reward. The referred tenant records which business brought it and how
-- far it went (cadastrou, ativou, assinou, or ineligible); the referrer's credits, one per referred
-- business and one per invoice, live in referral_credits (business table, RLS).

-- CreateEnum
CREATE TYPE "ReferralState" AS ENUM ('signed_up', 'activated', 'subscribed', 'ineligible');

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "referral_percent" INTEGER,
ADD COLUMN     "referral_state" "ReferralState",
ADD COLUMN     "referred_by_tenant_id" UUID;

-- CreateTable
CREATE TABLE "referral_credits" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "referred_tenant_id" UUID NOT NULL,
    "percent" INTEGER NOT NULL,
    "payment_id" TEXT NOT NULL,
    "due_date" DATE NOT NULL,
    "full_cents" INTEGER NOT NULL,
    "discount_cents" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referral_credits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "referral_credits_referred_tenant_id_key" ON "referral_credits"("referred_tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "referral_credits_payment_id_key" ON "referral_credits"("payment_id");

-- CreateIndex
CREATE INDEX "referral_credits_tenant_id_due_date_idx" ON "referral_credits"("tenant_id", "due_date");

-- CreateIndex
CREATE INDEX "tenants_referred_by_tenant_id_idx" ON "tenants"("referred_by_tenant_id");

-- AddForeignKey
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_referred_by_tenant_id_fkey" FOREIGN KEY ("referred_by_tenant_id") REFERENCES "tenants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_credits" ADD CONSTRAINT "referral_credits_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: a business never refers itself (H-75); the percentage is a real discount.
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_not_self_referred"
  CHECK ("referred_by_tenant_id" IS NULL OR "referred_by_tenant_id" <> "id");
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_referral_percent_range"
  CHECK ("referral_percent" IS NULL OR "referral_percent" BETWEEN 1 AND 99);

-- Hand-written: money in whole cents, a real discount, never more than the invoice; not self.
ALTER TABLE "referral_credits" ADD CONSTRAINT "referral_credits_amounts"
  CHECK ("percent" BETWEEN 1 AND 99 AND "discount_cents" > 0 AND "discount_cents" <= "full_cents");
ALTER TABLE "referral_credits" ADD CONSTRAINT "referral_credits_not_self"
  CHECK ("referred_tenant_id" <> "tenant_id");

-- Hand-written: RLS (RN-01). The referrer sees only its own credits.
alter table "referral_credits" enable row level security;
alter table "referral_credits" force row level security;
create policy tenant_isolation on "referral_credits"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
