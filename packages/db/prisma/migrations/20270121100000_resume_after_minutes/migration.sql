-- H-211 (owner, 21/12/2026): the assistant answers again after this many minutes without a
-- professional message in a conversation under human control. NULL = only the panel button.
ALTER TABLE "tenants" ADD COLUMN "resume_after_minutes" INTEGER DEFAULT 180;
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_resume_after_minutes_range"
  CHECK ("resume_after_minutes" IS NULL OR "resume_after_minutes" BETWEEN 15 AND 10080);
