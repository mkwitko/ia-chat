-- H-210: patient payments through the professional's Asaas sub-account (no split).

-- CreateEnum
CREATE TYPE "PaymentAccountStatus" AS ENUM ('awaiting_documents', 'in_review', 'approved', 'rejected');
-- CreateEnum
CREATE TYPE "PatientChargeStatus" AS ENUM ('pending', 'paid', 'overdue', 'cancelled');

-- CreateTable
CREATE TABLE "payment_accounts" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "asaas_account_id" TEXT NOT NULL,
    "wallet_id" TEXT NOT NULL,
    "api_key_enc" TEXT NOT NULL,
    "webhook_token_hash" TEXT NOT NULL,
    "status" "PaymentAccountStatus" NOT NULL DEFAULT 'awaiting_documents',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payment_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_customers" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "asaas_customer_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payment_customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patient_charges" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "appointment_id" UUID,
    "asaas_payment_id" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "due_date" DATE NOT NULL,
    "status" "PatientChargeStatus" NOT NULL DEFAULT 'pending',
    "invoice_url" TEXT NOT NULL,
    "paid_at" TIMESTAMPTZ,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "patient_charges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_events" (
    "id" TEXT NOT NULL,
    "tenant_id" UUID NOT NULL,
    CONSTRAINT "payment_events_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "payment_events_tenant_id_idx" ON "payment_events"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_accounts_tenant_id_key" ON "payment_accounts"("tenant_id");
-- CreateIndex
CREATE UNIQUE INDEX "payment_customers_tenant_id_contact_id_key" ON "payment_customers"("tenant_id", "contact_id");
-- CreateIndex
CREATE UNIQUE INDEX "patient_charges_asaas_payment_id_key" ON "patient_charges"("asaas_payment_id");
-- CreateIndex
CREATE INDEX "patient_charges_tenant_id_contact_id_idx" ON "patient_charges"("tenant_id", "contact_id");
-- CreateIndex
CREATE INDEX "patient_charges_tenant_id_status_idx" ON "patient_charges"("tenant_id", "status");
-- AddForeignKey
ALTER TABLE "payment_accounts" ADD CONSTRAINT "payment_accounts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "payment_customers" ADD CONSTRAINT "payment_customers_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- The FK checks read contacts and appointments, which forces RLS: lifted around them.
alter table "contacts" no force row level security;
alter table "appointments" no force row level security;

-- AddForeignKey
ALTER TABLE "payment_customers" ADD CONSTRAINT "payment_customers_tenant_id_contact_id_fkey" FOREIGN KEY ("tenant_id", "contact_id") REFERENCES "contacts"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "patient_charges" ADD CONSTRAINT "patient_charges_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "patient_charges" ADD CONSTRAINT "patient_charges_tenant_id_contact_id_fkey" FOREIGN KEY ("tenant_id", "contact_id") REFERENCES "contacts"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "patient_charges" ADD CONSTRAINT "patient_charges_tenant_id_appointment_id_fkey" FOREIGN KEY ("tenant_id", "appointment_id") REFERENCES "appointments"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

alter table "contacts" force row level security;
alter table "appointments" force row level security;

ALTER TABLE "patient_charges" ADD CONSTRAINT "patient_charges_amount_positive" CHECK ("amount_cents" > 0);

-- RN-01: tenant isolation.
alter table "payment_accounts" enable row level security;
alter table "payment_accounts" force row level security;
create policy tenant_isolation on "payment_accounts"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
revoke truncate on table "payment_accounts" from app_runtime;
alter table "payment_customers" enable row level security;
alter table "payment_customers" force row level security;
create policy tenant_isolation on "payment_customers"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
revoke truncate on table "payment_customers" from app_runtime;
alter table "patient_charges" enable row level security;
alter table "patient_charges" force row level security;
create policy tenant_isolation on "patient_charges"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
revoke truncate on table "patient_charges" from app_runtime;
alter table "payment_events" enable row level security;
alter table "payment_events" force row level security;
create policy tenant_isolation on "payment_events"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
revoke truncate on table "payment_events" from app_runtime;
