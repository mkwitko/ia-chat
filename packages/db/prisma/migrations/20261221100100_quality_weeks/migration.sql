-- H-59: weekly quality summary (counts only) and the validation-block flag on turns.
ALTER TABLE "turns" ADD COLUMN "validation_blocked" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "quality_weeks" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "week_start" DATE NOT NULL,
    "conversations" INTEGER NOT NULL,
    "handed_off" INTEGER NOT NULL,
    "unanswered" INTEGER NOT NULL,
    "validation_blocks" INTEGER NOT NULL,
    "first_response_sample" INTEGER NOT NULL,
    "first_response_median_seconds" INTEGER,
    "suggestions" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quality_weeks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "quality_weeks_tenant_id_week_start_key" ON "quality_weeks"("tenant_id", "week_start");

ALTER TABLE "quality_weeks" ADD CONSTRAINT "quality_weeks_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

alter table "quality_weeks" enable row level security;
alter table "quality_weeks" force row level security;
create policy tenant_isolation on "quality_weeks"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
