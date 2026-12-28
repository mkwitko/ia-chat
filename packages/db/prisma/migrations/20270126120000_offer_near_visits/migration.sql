-- H-274: the assistant and the booking link offer the times beside the visits already booked; a day
-- with no visit is arranged by the professional. Off by default.
ALTER TABLE "tenants" ADD COLUMN "offer_near_visits" BOOLEAN NOT NULL DEFAULT false;
