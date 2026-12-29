-- H-290: the professional turns the confirmation and the reminders on and off.
ALTER TABLE "tenants" ADD COLUMN "confirmation_enabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "tenants" ADD COLUMN "reminders_enabled" BOOLEAN NOT NULL DEFAULT true;
