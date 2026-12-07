-- H-110: the pre-registration feature joins the Recursos catalog. Own migration: a new enum
-- value cannot be used in the transaction that adds it.
ALTER TYPE "FeatureKey" ADD VALUE 'patient_preregistration';
