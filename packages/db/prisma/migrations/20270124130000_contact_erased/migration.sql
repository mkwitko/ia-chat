-- H-254 (RF-61): the person's record was erased on request. The row stays, without identity, because
-- financial records and appointments point at it.
ALTER TABLE "contacts" ADD COLUMN "erased_at" TIMESTAMPTZ;
