-- H-56: the Pro features join the Recursos catalog. Own migration: a new enum value cannot be
-- used in the transaction that adds it.
ALTER TYPE "FeatureKey" ADD VALUE 'waitlist';
ALTER TYPE "FeatureKey" ADD VALUE 'package_balance';
ALTER TYPE "FeatureKey" ADD VALUE 'recovered_report';
ALTER TYPE "FeatureKey" ADD VALUE 'no_show_follow_up';
ALTER TYPE "FeatureKey" ADD VALUE 'lead_follow_up';
ALTER TYPE "FeatureKey" ADD VALUE 'review_request';
