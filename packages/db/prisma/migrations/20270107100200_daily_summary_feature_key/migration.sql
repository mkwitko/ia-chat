-- H-108: the daily summary joins the Recursos catalog. Own migration: a new enum value cannot be
-- used in the transaction that adds it.
ALTER TYPE "FeatureKey" ADD VALUE 'daily_summary';
