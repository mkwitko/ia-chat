-- H-83: the client's personal booking link.

-- AlterEnum
ALTER TYPE "AppointmentCreator" ADD VALUE 'link';

-- CreateTable
CREATE TABLE "booking_links" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "secret_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "appointment_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_links_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "booking_links_secret_hash_key" ON "booking_links"("secret_hash");

-- CreateIndex
CREATE INDEX "booking_links_tenant_id_contact_id_idx" ON "booking_links"("tenant_id", "contact_id");

-- CreateIndex
CREATE INDEX "booking_links_tenant_id_appointment_id_idx" ON "booking_links"("tenant_id", "appointment_id");

-- AddForeignKey
ALTER TABLE "booking_links" ADD CONSTRAINT "booking_links_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey (the check reads the parents, which force RLS: lifted for the statement only)
alter table "contacts" no force row level security;
alter table "appointments" no force row level security;
ALTER TABLE "booking_links" ADD CONSTRAINT "booking_links_tenant_id_contact_id_fkey" FOREIGN KEY ("tenant_id", "contact_id") REFERENCES "contacts"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "booking_links" ADD CONSTRAINT "booking_links_tenant_id_appointment_id_fkey" FOREIGN KEY ("tenant_id", "appointment_id") REFERENCES "appointments"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
alter table "contacts" force row level security;
alter table "appointments" force row level security;

-- Hand-written: RLS (RN-01).
alter table "booking_links" enable row level security;
alter table "booking_links" force row level security;
create policy tenant_isolation on "booking_links"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
