-- JOR-07 (H-134, H-135): the satisfaction answer (a score, never text) and the package return
-- interval the professional sets.

-- AlterEnum
ALTER TYPE "FeatureKey" ADD VALUE 'satisfaction_survey';

-- AlterEnum
ALTER TYPE "ScheduledMessageKind" ADD VALUE 'satisfaction_survey';

-- AlterTable (H-135: same bounds as services.return_after_days, H-104)
ALTER TABLE "client_packages"
  ADD COLUMN "return_after_days" INTEGER,
  ADD CONSTRAINT "client_packages_return_after_days_check" CHECK ("return_after_days" IS NULL OR "return_after_days" BETWEEN 7 AND 365);

-- CreateTable
CREATE TABLE "satisfaction_responses" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "appointment_id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "score" SMALLINT NOT NULL,
    "handled_at" TIMESTAMPTZ,
    "seen_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "satisfaction_responses_pkey" PRIMARY KEY ("id"),
    -- Hand-written: three options only (1 poderia melhorar, 2 bom, 3 ótimo).
    CONSTRAINT "satisfaction_responses_score_check" CHECK ("score" BETWEEN 1 AND 3)
);

-- CreateIndex
CREATE INDEX "satisfaction_responses_tenant_id_created_at_idx" ON "satisfaction_responses"("tenant_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "satisfaction_responses_tenant_id_appointment_id_key" ON "satisfaction_responses"("tenant_id", "appointment_id");

-- The foreign key checks read appointments and contacts, which force RLS; lift it for the DDL only.
alter table "appointments" no force row level security;
alter table "contacts" no force row level security;

-- AddForeignKey
ALTER TABLE "satisfaction_responses" ADD CONSTRAINT "satisfaction_responses_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "satisfaction_responses" ADD CONSTRAINT "satisfaction_responses_tenant_id_appointment_id_fkey" FOREIGN KEY ("tenant_id", "appointment_id") REFERENCES "appointments"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "satisfaction_responses" ADD CONSTRAINT "satisfaction_responses_tenant_id_contact_id_fkey" FOREIGN KEY ("tenant_id", "contact_id") REFERENCES "contacts"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

alter table "appointments" force row level security;
alter table "contacts" force row level security;

-- RN-01: tenant isolation.
alter table "satisfaction_responses" enable row level security;
alter table "satisfaction_responses" force row level security;
create policy tenant_isolation on "satisfaction_responses"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
revoke truncate on table "satisfaction_responses" from app_runtime;
