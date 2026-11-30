-- H-53: readings of images the patient sent (suggestions for the professional only).

-- CreateEnum
CREATE TYPE "ReadingKind" AS ENUM ('pix_receipt', 'id_document', 'medical_request');

-- CreateEnum
CREATE TYPE "ReadingState" AS ENUM ('suggested', 'accepted', 'dismissed');

-- CreateTable
CREATE TABLE "image_readings" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "kind" "ReadingKind" NOT NULL,
    "data" JSONB NOT NULL,
    "payment_id" UUID,
    "state" "ReadingState" NOT NULL DEFAULT 'suggested',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "image_readings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "image_readings_tenant_id_contact_id_idx" ON "image_readings"("tenant_id", "contact_id");

-- CreateIndex
CREATE INDEX "image_readings_tenant_id_payment_id_idx" ON "image_readings"("tenant_id", "payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "image_readings_tenant_id_message_id_key" ON "image_readings"("tenant_id", "message_id");

-- AddForeignKey
ALTER TABLE "image_readings" ADD CONSTRAINT "image_readings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: the message and the contact of the same tenant; the reading goes with them.
-- The FK validation reads messages and contacts: lift their forced RLS until the end.
alter table "messages" no force row level security;
alter table "contacts" no force row level security;
ALTER TABLE "image_readings" ADD CONSTRAINT "image_readings_message_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE;
ALTER TABLE "image_readings" ADD CONSTRAINT "image_readings_contact_fkey" FOREIGN KEY ("tenant_id", "contact_id") REFERENCES "contacts"("tenant_id", "id") ON DELETE CASCADE;

alter table "messages" force row level security;
alter table "contacts" force row level security;

-- Hand-written: RLS (RN-01).
alter table "image_readings" enable row level security;
alter table "image_readings" force row level security;
create policy tenant_isolation on "image_readings"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
