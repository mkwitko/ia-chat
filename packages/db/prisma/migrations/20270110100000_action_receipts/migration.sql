-- JOR-01 (H-124): tries of the calendar reconcile job on a `failed` appointment (it stops at 3),
-- and the version of the fixed prompt rules each turn ran with. Both tables already have
-- tenant_id and RLS (tenant_isolation); the new columns inherit it.

ALTER TABLE "appointments"
  ADD COLUMN "calendar_attempts" SMALLINT NOT NULL DEFAULT 0,
  ADD CONSTRAINT "appointments_calendar_attempts_non_negative" CHECK ("calendar_attempts" >= 0);

ALTER TABLE "turns" ADD COLUMN "prompt_version" TEXT;
