-- H-281: the professional marks who was already a client before the system.
ALTER TABLE "contacts" ADD COLUMN "returning_client" BOOLEAN NOT NULL DEFAULT false;
