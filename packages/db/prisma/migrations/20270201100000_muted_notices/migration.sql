-- H-303: the notices the professional turned off, by group. Empty: every notice goes out.
ALTER TABLE "tenants" ADD COLUMN "muted_notices" TEXT[] NOT NULL DEFAULT '{}';
