-- H-226: offered starts every N minutes from the window start; 0 = follow the service duration.
ALTER TABLE "tenants" ADD COLUMN "slot_start_step_minutes" INTEGER NOT NULL DEFAULT 0;
