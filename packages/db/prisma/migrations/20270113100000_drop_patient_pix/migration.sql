-- H-154 (owner decision, 09/12/2026): the product no longer receives patient money by Pix.
-- Drops the deposit (H-52), the Pix receipt reading (H-53, receipt part) and the session charge
-- (H-107). Irreversible: the rows go with the tables.

-- Rows that use the enum values about to go, across every tenant: RLS is lifted for these
-- statements only (as in 20270107100100_session_charges).
alter table "feature_settings" no force row level security;
alter table "image_readings" no force row level security;
DELETE FROM "feature_settings"
  WHERE "feature"::text IN ('pix_deposit', 'ocr_pix_receipt', 'session_pix_charge');
DELETE FROM "image_readings" WHERE "kind"::text = 'pix_receipt';
alter table "feature_settings" force row level security;
alter table "image_readings" force row level security;

-- AlterEnum
CREATE TYPE "FeatureKey_new" AS ENUM ('audio_transcription', 'ocr_id_card', 'ocr_medical_request', 'waitlist', 'package_balance', 'recovered_report', 'no_show_follow_up', 'lead_follow_up', 'review_request', 'reactivation', 'crm', 'quality_report', 'return_alert', 'no_show_risk_reminder', 'reminder_buttons', 'patient_preregistration', 'daily_summary', 'service_discounts', 'satisfaction_survey');
ALTER TABLE "feature_settings" ALTER COLUMN "feature" TYPE "FeatureKey_new" USING ("feature"::text::"FeatureKey_new");
ALTER TYPE "FeatureKey" RENAME TO "FeatureKey_old";
ALTER TYPE "FeatureKey_new" RENAME TO "FeatureKey";
DROP TYPE "FeatureKey_old";

-- AlterEnum
CREATE TYPE "ReadingKind_new" AS ENUM ('id_document', 'medical_request');
ALTER TABLE "image_readings" ALTER COLUMN "kind" TYPE "ReadingKind_new" USING ("kind"::text::"ReadingKind_new");
ALTER TYPE "ReadingKind" RENAME TO "ReadingKind_old";
ALTER TYPE "ReadingKind_new" RENAME TO "ReadingKind";
DROP TYPE "ReadingKind_old";

-- DropIndex
DROP INDEX "image_readings_tenant_id_payment_id_idx";

-- AlterTable (the check services_deposit_cents_positive goes with the column)
ALTER TABLE "image_readings" DROP COLUMN "payment_id";
ALTER TABLE "services" DROP COLUMN "deposit_cents";

-- DropTable (foreign keys, indexes and RLS policies go with each table)
DROP TABLE "deposit_settings";
DROP TABLE "payments";
DROP TABLE "session_charges";

-- DropEnum
DROP TYPE "PaymentStatus";
DROP TYPE "SessionChargeKind";
DROP TYPE "SessionChargeStatus";
