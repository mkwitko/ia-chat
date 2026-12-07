-- H-112: discounts the owner lets the assistant offer.

-- CreateEnum
CREATE TYPE "DiscountKind" AS ENUM ('percent', 'fixed');

-- CreateTable
CREATE TABLE "service_discounts" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "service_id" UUID,
    "kind" "DiscountKind" NOT NULL,
    "value" INTEGER NOT NULL,
    "condition" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "service_discounts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "service_discounts_value_range" CHECK (
      ("kind" = 'percent' AND "value" BETWEEN 1 AND 99) OR ("kind" = 'fixed' AND "value" > 0)
    )
);

-- CreateIndex
CREATE INDEX "service_discounts_tenant_id_active_idx" ON "service_discounts"("tenant_id", "active");

-- CreateIndex
CREATE UNIQUE INDEX "service_discounts_tenant_id_id_key" ON "service_discounts"("tenant_id", "id");

-- AddForeignKey
ALTER TABLE "service_discounts" ADD CONSTRAINT "service_discounts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey (the check reads the parent, which forces RLS: lifted for the statement only;
-- a null service_id means every service and is not checked)
alter table "services" no force row level security;
ALTER TABLE "service_discounts" ADD CONSTRAINT "service_discounts_tenant_id_service_id_fkey" FOREIGN KEY ("tenant_id", "service_id") REFERENCES "services"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
alter table "services" force row level security;

-- Hand-written: RLS (RN-01).
alter table "service_discounts" enable row level security;
alter table "service_discounts" force row level security;
create policy tenant_isolation on "service_discounts"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
