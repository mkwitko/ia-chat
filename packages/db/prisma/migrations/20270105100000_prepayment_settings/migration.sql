-- H-85: the professional configures prepayment (none, deposit or full price; fixed or percent;
-- required or optional; accepted methods). Existing rows keep the H-52 behaviour.

-- CreateEnum
CREATE TYPE "PrepaymentMode" AS ENUM ('none', 'deposit', 'full');

-- CreateEnum
CREATE TYPE "DepositAmountKind" AS ENUM ('fixed', 'percent');

-- CreateEnum
CREATE TYPE "DepositMethod" AS ENUM ('pix', 'card');

-- AlterTable
ALTER TABLE "deposit_settings" ADD COLUMN     "amount_kind" "DepositAmountKind" NOT NULL DEFAULT 'fixed',
ADD COLUMN     "fixed_cents" INTEGER,
ADD COLUMN     "methods" "DepositMethod"[] DEFAULT ARRAY['pix']::"DepositMethod"[],
ADD COLUMN     "mode" "PrepaymentMode" NOT NULL DEFAULT 'deposit',
ADD COLUMN     "percent" INTEGER,
ADD COLUMN     "required" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "services" ADD COLUMN     "deposit_percent" INTEGER;

-- Hand-written: positive integer cents, percent within 1..100, at least one method, one override
-- per service. deposit_settings and services already carry tenant_id with forced RLS
-- (20261217100000_deposit and init); the new columns fall under the same tenant_isolation policy.
alter table "deposit_settings" add constraint deposit_settings_fixed_cents_positive
  check (fixed_cents is null or fixed_cents > 0);
alter table "deposit_settings" add constraint deposit_settings_percent_range
  check (percent is null or percent between 1 and 100);
alter table "deposit_settings" add constraint deposit_settings_methods_present
  check (cardinality(methods) > 0);
alter table "services" add constraint services_deposit_percent_range
  check (deposit_percent is null or deposit_percent between 1 and 100);
alter table "services" add constraint services_one_deposit_override
  check (deposit_cents is null or deposit_percent is null);
