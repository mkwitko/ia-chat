-- Public site: the plan card a visitor clicked before asking for an invite (optional, interest
-- only). Platform table, no tenant and no RLS, like the rest of waitlist_entries.
ALTER TABLE "waitlist_entries" ADD COLUMN "plan" "Plan";
