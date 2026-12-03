-- Owner decision, 03/12/2026: the setup fee is charged when the client chooses a plan, and the
-- first month apart, when the assistant is turned on. This holds that open first-month charge.

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "first_month_payment_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "tenants_first_month_payment_id_key" ON "tenants"("first_month_payment_id");
