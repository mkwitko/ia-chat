-- H-169: when a plan released by hand (courtesy) stops holding. Null = no end date (a paid
-- subscription, or a courtesy from before this column). A column of tenants, not a new table,
-- so RLS and the isolation test are unchanged.
ALTER TABLE tenants ADD COLUMN plan_ends_at timestamptz;
