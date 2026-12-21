-- H-214: Meta templates per client, one row per submitted version (an edit is a new template).
CREATE TYPE "TemplateStatus" AS ENUM ('pending', 'approved', 'rejected', 'paused', 'disabled');
CREATE TYPE "TemplateSource" AS ENUM ('user', 'system');

CREATE TABLE "message_template_versions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "base_name" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "params" TEXT[],
    "buttons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "source" "TemplateSource" NOT NULL,
    "meta_template_id" TEXT,
    "status" "TemplateStatus" NOT NULL DEFAULT 'pending',
    "rejection_reason" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "submitted_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_template_versions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "message_template_versions_tenant_id_name_key"
  ON "message_template_versions"("tenant_id", "name");
CREATE UNIQUE INDEX "message_template_versions_tenant_id_base_name_version_key"
  ON "message_template_versions"("tenant_id", "base_name", "version");
CREATE INDEX "message_template_versions_tenant_id_status_idx"
  ON "message_template_versions"("tenant_id", "status");
-- Exactly one active version per client and template.
CREATE UNIQUE INDEX "message_template_versions_one_active"
  ON "message_template_versions"("tenant_id", "base_name") WHERE "active";

ALTER TABLE "message_template_versions" ADD CONSTRAINT "message_template_versions_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

alter table "message_template_versions" enable row level security;
alter table "message_template_versions" force row level security;
create policy tenant_isolation on "message_template_versions"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
revoke truncate on table "message_template_versions" from app_runtime;

-- The template status webhook names only the WABA: route it like a phone number (platform table).
-- Reading channels as the owner needs the forced RLS lifted for this statement only.
alter table "channels" no force row level security;
insert into "channel_routes" ("account_id", "tenant_id", "channel_id")
  select "waba_id", "tenant_id", "id" from "channels"
  where "waba_id" is not null and "kind" = 'cloud_api'
  on conflict ("account_id") do nothing;
alter table "channels" force row level security;
