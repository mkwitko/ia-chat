-- H-273: a couple books one visit of two consecutive slots. The row says how many people it is for,
-- so a move keeps the length even if the service's duration changes. The table keeps its tenant_id
-- and RLS policy: a column added changes neither.
ALTER TABLE appointments ADD COLUMN people smallint NOT NULL DEFAULT 1;
ALTER TABLE appointments ADD CONSTRAINT appointments_people_range CHECK (people BETWEEN 1 AND 2);
