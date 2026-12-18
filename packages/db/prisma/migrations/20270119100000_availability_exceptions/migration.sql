-- Spec 05: days on request (by weekday or date) and hours of a single date.

-- CreateEnum
CREATE TYPE "AvailabilityExceptionKind" AS ENUM ('on_request', 'hours');

-- CreateTable
CREATE TABLE "availability_exceptions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "professional_id" UUID NOT NULL,
    "kind" "AvailabilityExceptionKind" NOT NULL,
    "weekday" SMALLINT,
    "on_date" DATE,
    "start_time" TIME(0),
    "end_time" TIME(0),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "availability_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "availability_exceptions_tenant_id_professional_id_on_date_idx" ON "availability_exceptions"("tenant_id", "professional_id", "on_date");

-- AddForeignKey
ALTER TABLE "availability_exceptions" ADD CONSTRAINT "availability_exceptions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The FK check reads professionals, which forces RLS: lifted around it, as in professional_services.
alter table "professionals" no force row level security;

-- AddForeignKey
ALTER TABLE "availability_exceptions" ADD CONSTRAINT "availability_exceptions_tenant_id_professional_id_fkey" FOREIGN KEY ("tenant_id", "professional_id") REFERENCES "professionals"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

alter table "professionals" force row level security;

-- Hand-written: on_request is a weekday XOR a date with no times; hours is one window of a date.
ALTER TABLE "availability_exceptions" ADD CONSTRAINT "availability_exceptions_shape" CHECK (
  ("kind" = 'on_request' AND ("weekday" IS NULL) <> ("on_date" IS NULL)
     AND "start_time" IS NULL AND "end_time" IS NULL
     AND ("weekday" IS NULL OR "weekday" BETWEEN 0 AND 6))
  OR
  ("kind" = 'hours' AND "weekday" IS NULL AND "on_date" IS NOT NULL
     AND "start_time" IS NOT NULL AND "end_time" IS NOT NULL
     AND ("end_time" > "start_time" OR "end_time" = TIME '00:00'))
);

-- A weekday or a date is on request once per professional.
CREATE UNIQUE INDEX "availability_exceptions_weekday_key"
  ON "availability_exceptions"("tenant_id", "professional_id", "weekday")
  WHERE "kind" = 'on_request' AND "weekday" IS NOT NULL;
CREATE UNIQUE INDEX "availability_exceptions_date_key"
  ON "availability_exceptions"("tenant_id", "professional_id", "on_date")
  WHERE "kind" = 'on_request' AND "on_date" IS NOT NULL;

-- RN-01: tenant isolation.
alter table "availability_exceptions" enable row level security;
alter table "availability_exceptions" force row level security;
create policy tenant_isolation on "availability_exceptions"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
revoke truncate on table "availability_exceptions" from app_runtime;
