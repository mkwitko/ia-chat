-- H-110 (research 09 #15): administrative pre-registration of a new patient. The birth date
-- column already exists (contacts.birth_date, a date); "como conheceu" is a closed list and the
-- owner chooses which fields the assistant may ask. Nothing here is clinical.
CREATE TYPE "HeardFrom" AS ENUM ('referral', 'instagram', 'google', 'passing_by', 'other');
CREATE TYPE "PreregField" AS ENUM ('full_name', 'birth_date', 'heard_from');

ALTER TABLE "contacts" ADD COLUMN "heard_from" "HeardFrom";

ALTER TABLE "tenants"
  ADD COLUMN "preregistration_fields" "PreregField"[]
  NOT NULL DEFAULT ARRAY['full_name', 'birth_date', 'heard_from']::"PreregField"[];
