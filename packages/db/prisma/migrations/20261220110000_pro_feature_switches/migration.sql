-- H-56 (owner decision, 30/11/2026): one control per feature. The owner's own switches move to
-- feature_settings and their columns go away. A switch that was on becomes a saved "on" choice,
-- so nothing changes where the plan includes the feature; below Pro the readers ignore the row
-- (the feature stops) and it comes back as it was if the tenant moves up.

-- Hand-written: the owner writes rows of every tenant here, so RLS is relaxed for the owner only
-- while copying (the runtime role is never exempt). One transaction, so a failure never leaves the
-- table without forced RLS.
begin;

alter table "feature_settings" no force row level security;

insert into "feature_settings" ("tenant_id", "feature", "enabled")
select "id", 'no_show_follow_up'::"FeatureKey", true from "tenants" where "no_show_follow_up"
union all
select "id", 'lead_follow_up'::"FeatureKey", true from "tenants" where "lead_follow_up"
union all
select "id", 'review_request'::"FeatureKey", true from "tenants" where "review_request"
on conflict ("tenant_id", "feature") do nothing;

alter table "feature_settings" force row level security;

-- AlterTable
ALTER TABLE "tenants" DROP COLUMN "lead_follow_up",
DROP COLUMN "no_show_follow_up",
DROP COLUMN "review_request";

commit;
