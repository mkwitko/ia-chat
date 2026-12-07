-- H-104: per service, "invite the client back N days after the last attended visit"; null = off.
-- services already has tenant_id and RLS; a column needs no new policy.
ALTER TABLE "services"
  ADD COLUMN "return_after_days" INTEGER,
  ADD CONSTRAINT "services_return_after_days_check" CHECK ("return_after_days" IS NULL OR "return_after_days" BETWEEN 7 AND 365);
