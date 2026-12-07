-- H-108: local time of the professional's morning summary, minutes after midnight; default 07:30.
ALTER TABLE "tenants" ADD COLUMN "daily_summary_minute" integer NOT NULL DEFAULT 450;
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_daily_summary_minute_range"
  CHECK ("daily_summary_minute" >= 0 AND "daily_summary_minute" < 1440);
