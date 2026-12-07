-- H-107: Pix charge for a session or a package, paid to the professional's own key.

-- CreateEnum
CREATE TYPE "SessionChargeKind" AS ENUM ('session', 'package');

-- CreateEnum
CREATE TYPE "SessionChargeStatus" AS ENUM ('pending', 'paid', 'cancelled');

-- CreateTable
CREATE TABLE "session_charges" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "kind" "SessionChargeKind" NOT NULL,
    "description" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "package_sessions" INTEGER,
    "appointment_id" UUID,
    "status" "SessionChargeStatus" NOT NULL DEFAULT 'pending',
    "paid_at" TIMESTAMPTZ,
    "client_package_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_charges_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "session_charges_amount_positive" CHECK ("amount_cents" > 0),
    CONSTRAINT "session_charges_package_sessions" CHECK (("kind" = 'package') = ("package_sessions" IS NOT NULL))
);

-- CreateIndex
CREATE INDEX "session_charges_tenant_id_status_created_at_idx" ON "session_charges"("tenant_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "session_charges_tenant_id_contact_id_idx" ON "session_charges"("tenant_id", "contact_id");

-- CreateIndex
CREATE UNIQUE INDEX "session_charges_tenant_id_id_key" ON "session_charges"("tenant_id", "id");

-- AddForeignKey
ALTER TABLE "session_charges" ADD CONSTRAINT "session_charges_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey (the check reads the parent, which forces RLS: lifted for the statement only)
alter table "contacts" no force row level security;
ALTER TABLE "session_charges" ADD CONSTRAINT "session_charges_tenant_id_contact_id_fkey" FOREIGN KEY ("tenant_id", "contact_id") REFERENCES "contacts"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
alter table "contacts" force row level security;

-- Hand-written: RLS (RN-01).
alter table "session_charges" enable row level security;
alter table "session_charges" force row level security;
create policy tenant_isolation on "session_charges"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
