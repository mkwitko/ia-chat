-- H-183: the owner is warned 7 days and 1 day before a courtesy plan ends, and when it ends; each
-- notice once. The moment a notice was claimed; the operator granting the plan again clears all
-- three. Columns of tenants, so RLS and the isolation test are unchanged.
ALTER TABLE tenants ADD COLUMN plan_notice_week_sent_at timestamptz;
ALTER TABLE tenants ADD COLUMN plan_notice_day_sent_at timestamptz;
ALTER TABLE tenants ADD COLUMN plan_notice_ended_sent_at timestamptz;
