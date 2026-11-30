-- H-57: reactivation of clients who stopped coming. The ledger of what was sent and the owner's
-- "days without a visit" (90 by default).

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN "reactivation_days" INTEGER NOT NULL DEFAULT 90;

-- CreateTable
CREATE TABLE "reactivation_sends" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "provider_message_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reactivation_sends_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reactivation_sends_tenant_id_contact_id_created_at_idx" ON "reactivation_sends"("tenant_id", "contact_id", "created_at");

-- AddForeignKey
ALTER TABLE "reactivation_sends" ADD CONSTRAINT "reactivation_sends_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: the contact of the same tenant. The FK validation reads contacts: lift their
-- forced RLS until the end.
alter table "contacts" no force row level security;
ALTER TABLE "reactivation_sends" ADD CONSTRAINT "reactivation_sends_tenant_id_contact_id_fkey" FOREIGN KEY ("tenant_id", "contact_id") REFERENCES "contacts"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
alter table "contacts" force row level security;

-- Hand-written: RLS (RN-01).
alter table "reactivation_sends" enable row level security;
alter table "reactivation_sends" force row level security;
create policy tenant_isolation on "reactivation_sends"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
