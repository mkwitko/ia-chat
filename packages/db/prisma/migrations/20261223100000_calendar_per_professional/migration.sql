-- H-45: Google Calendar per professional. The tenant's existing integration becomes the first
-- professional's (it already only served them). RLS on the table is unchanged (tenant_id).

ALTER TABLE "calendar_integrations" ADD COLUMN "professional_id" UUID;

-- The backfill and the new foreign key cross tenants: lift the forced row security for it only.
alter table "calendar_integrations" no force row level security;
alter table "professionals" no force row level security;
UPDATE "calendar_integrations" c
SET "professional_id" = (
  SELECT p."id" FROM "professionals" p
  WHERE p."tenant_id" = c."tenant_id"
  ORDER BY p."created_at", p."id"
  LIMIT 1
);

-- An integration without any professional served nobody.
DELETE FROM "calendar_integrations" WHERE "professional_id" IS NULL;

ALTER TABLE "calendar_integrations" ALTER COLUMN "professional_id" SET NOT NULL;

DROP INDEX "calendar_integrations_tenant_id_key";

CREATE UNIQUE INDEX "calendar_integrations_tenant_id_professional_id_key" ON "calendar_integrations"("tenant_id", "professional_id");

ALTER TABLE "calendar_integrations" ADD CONSTRAINT "calendar_integrations_tenant_id_professional_id_fkey" FOREIGN KEY ("tenant_id", "professional_id") REFERENCES "professionals"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Restored after the foreign key check, which also reads both tables across tenants.
alter table "professionals" force row level security;
alter table "calendar_integrations" force row level security;

-- Never used: each professional's calendar lives in their integration row.
ALTER TABLE "professionals" DROP COLUMN "google_calendar_id";
