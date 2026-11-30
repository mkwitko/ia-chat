-- Owner decision (30/11/2026): one-time setup fee (R$ 497,00, packages/core plans.ts) in two
-- installments with the first two months, and no free trial. Platform table (tenants): no RLS change.
CREATE TYPE "SetupFee" AS ENUM ('due', 'paid', 'waived');

ALTER TABLE "tenants" ADD COLUMN "setup_fee" "SetupFee" NOT NULL DEFAULT 'due';
ALTER TABLE "tenants" ADD COLUMN "setup_fee_payment_id" TEXT;
CREATE UNIQUE INDEX "tenants_setup_fee_payment_id_key" ON "tenants"("setup_fee_payment_id");
-- The fee is paid in two installments: the second is its own one-off charge, a month later.
ALTER TABLE "tenants" ADD COLUMN "setup_fee_second_payment_id" TEXT;
CREATE UNIQUE INDEX "tenants_setup_fee_second_payment_id_key" ON "tenants"("setup_fee_second_payment_id");

-- Tenants that already passed the setup (pilot, trials, subscribers) joined without a fee: waived.
-- Invited ones still in "setup" follow the new rule.
UPDATE "tenants" SET "setup_fee" = 'waived' WHERE "status"::text <> 'setup';

-- No new trial: a connected channel no longer starts a clock, and a new tenant gets no end date.
-- A tenant already in its trial keeps its end date; the hourly sweep still ends it then.
DROP TRIGGER IF EXISTS "channels_start_trial" ON "channels";
DROP FUNCTION IF EXISTS start_trial_on_connect();
ALTER TABLE "tenants" ALTER COLUMN "trial_ends_at" DROP DEFAULT;
