-- H-59: the quality report joins the Recursos catalog. Own migration: a new enum value cannot be
-- used in the transaction that adds it.
ALTER TYPE "FeatureKey" ADD VALUE 'quality_report';
