-- JOR-03 (H-127): the patient's operational memory. Closed kinds, typed values, never text.

-- CreateEnum
CREATE TYPE "ContactFactKind" AS ENUM ('preferred_period', 'preferred_weekdays', 'service_interest');

-- CreateEnum
CREATE TYPE "FactSource" AS ENUM ('patient', 'professional', 'system');

-- CreateTable
CREATE TABLE "contact_facts" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "kind" "ContactFactKind" NOT NULL,
    "source" "FactSource" NOT NULL,
    "period" "DayPeriod",
    "weekdays" SMALLINT[] DEFAULT ARRAY[]::SMALLINT[],
    "service_id" UUID,
    "confirmed_at" TIMESTAMPTZ,
    "expires_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contact_facts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "contact_facts_tenant_id_contact_id_kind_key" ON "contact_facts"("tenant_id", "contact_id", "kind");

-- The foreign key checks read contacts and services, which force RLS; lift it for the DDL only.
alter table "contacts" no force row level security;
alter table "services" no force row level security;

-- AddForeignKey
ALTER TABLE "contact_facts" ADD CONSTRAINT "contact_facts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_facts" ADD CONSTRAINT "contact_facts_tenant_id_contact_id_fkey" FOREIGN KEY ("tenant_id", "contact_id") REFERENCES "contacts"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_facts" ADD CONSTRAINT "contact_facts_tenant_id_service_id_fkey" FOREIGN KEY ("tenant_id", "service_id") REFERENCES "services"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

alter table "contacts" force row level security;
alter table "services" force row level security;

-- Hand-written. Each kind fills exactly its own column; weekdays are 0 (Sunday) to 6; what the
-- patient said always has an expiry.
ALTER TABLE "contact_facts" ADD CONSTRAINT "contact_facts_value_matches_kind" CHECK (
  CASE "kind"
    WHEN 'preferred_period' THEN "period" IS NOT NULL AND "service_id" IS NULL
      AND coalesce(cardinality("weekdays"), 0) = 0
    WHEN 'preferred_weekdays' THEN "period" IS NULL AND "service_id" IS NULL
      AND cardinality("weekdays") BETWEEN 1 AND 7
      AND "weekdays" <@ ARRAY[0, 1, 2, 3, 4, 5, 6]::SMALLINT[]
    WHEN 'service_interest' THEN "service_id" IS NOT NULL AND "period" IS NULL
      AND coalesce(cardinality("weekdays"), 0) = 0
  END
);
ALTER TABLE "contact_facts" ADD CONSTRAINT "contact_facts_patient_expires" CHECK (
  "source" <> 'patient' OR "expires_at" IS NOT NULL
);

-- RN-01: tenant isolation.
alter table "contact_facts" enable row level security;
alter table "contact_facts" force row level security;
create policy tenant_isolation on "contact_facts"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
revoke truncate on table "contact_facts" from app_runtime;
