-- H-80: per-service details (what to bring, preparation, attire, cancellation policy) and the
-- client's structured preferences. Both tables already have RLS (tenant_isolation).

-- CreateEnum
CREATE TYPE "DayPeriod" AS ENUM ('morning', 'afternoon', 'evening');

-- AlterTable
ALTER TABLE "services" ADD COLUMN "what_to_bring" TEXT,
ADD COLUMN "preparation" TEXT,
ADD COLUMN "attire" TEXT,
ADD COLUMN "cancellation_policy" TEXT;

-- AlterTable
ALTER TABLE "contacts" ADD COLUMN "call_name" TEXT,
ADD COLUMN "preferred_period" "DayPeriod",
ADD COLUMN "preferred_weekdays" SMALLINT[] DEFAULT ARRAY[]::SMALLINT[];

-- Hand-written: short texts and valid weekdays (the API validates them too).
alter table "services" add constraint services_details_length check (
  coalesce(length(what_to_bring), 0) <= 300 and coalesce(length(preparation), 0) <= 300
  and coalesce(length(attire), 0) <= 300 and coalesce(length(cancellation_policy), 0) <= 300
);
alter table "contacts" add constraint contacts_call_name_length
  check (coalesce(length(call_name), 0) <= 40);
alter table "contacts" add constraint contacts_preferred_weekdays_valid
  check (preferred_weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]);
