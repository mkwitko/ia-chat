-- JOR-05 (H-130, H-131): contextual recovery and the smart waitlist.

-- CreateEnum
CREATE TYPE "RecoveryReason" AS ENUM ('asked_price', 'slots_not_chosen', 'booking_unfinished', 'cancelled', 'no_show', 'package_finished');

-- AlterTable
ALTER TABLE "scheduled_messages" ADD COLUMN "recovery_reason" "RecoveryReason";

-- A recovery row always says why; no other kind has a reason.
ALTER TABLE "scheduled_messages" ADD CONSTRAINT "scheduled_messages_recovery_reason_check"
  CHECK (("kind" = 'recovery') = ("recovery_reason" IS NOT NULL));

-- CreateIndex
CREATE INDEX "scheduled_messages_tenant_id_contact_id_kind_idx" ON "scheduled_messages"("tenant_id", "contact_id", "kind");

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN "recovery_texts" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "slot_waitlist_entries" ADD COLUMN "periods" "DayPeriod"[] DEFAULT ARRAY[]::"DayPeriod"[],
ADD COLUMN "weekdays" SMALLINT[] DEFAULT ARRAY[]::SMALLINT[];

ALTER TABLE "slot_waitlist_entries" ADD CONSTRAINT "slot_waitlist_entries_weekdays_check"
  CHECK ("weekdays" <@ ARRAY[0, 1, 2, 3, 4, 5, 6]::SMALLINT[]);

-- H-131: an open waitlist offer holds its slot against every other booking (assistant, link,
-- panel) until it is accepted or expires. One advisory lock per tenant serializes the offer's
-- "is the slot free" check with the booking's "is the slot held" check, so the two can never
-- both pass. The panel may override (app.hold_override = 'on', set in its transaction only).
-- ponytail: tenant-wide lock; per professional and day if bookings ever queue on it.
CREATE FUNCTION lock_slot_holds(tenant UUID) RETURNS void
LANGUAGE sql VOLATILE AS $$
  SELECT pg_advisory_xact_lock(hashtextextended('slot_holds:' || tenant::text, 0));
$$;

CREATE FUNCTION appointments_respect_holds() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'cancelled' THEN
    RETURN NEW;
  END IF;
  PERFORM lock_slot_holds(NEW.tenant_id);
  IF coalesce(current_setting('app.hold_override', true), '') = 'on' THEN
    RETURN NEW;
  END IF;
  IF EXISTS (
    SELECT 1
    FROM slot_offers o
    JOIN slot_waitlist_entries e ON e.tenant_id = o.tenant_id AND e.id = o.entry_id
    JOIN services s ON s.tenant_id = e.tenant_id AND s.id = e.service_id
    WHERE o.tenant_id = NEW.tenant_id
      AND o.state = 'open'
      AND e.contact_id <> NEW.contact_id
      AND o.starts_at < NEW.ends_at
      AND o.starts_at + make_interval(mins => s.duration_minutes) > NEW.starts_at
  ) THEN
    RAISE EXCEPTION 'slot_held_by_offer' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER appointments_respect_holds
  BEFORE INSERT ON "appointments"
  FOR EACH ROW EXECUTE FUNCTION appointments_respect_holds();

GRANT EXECUTE ON FUNCTION lock_slot_holds(UUID) TO app_runtime;
