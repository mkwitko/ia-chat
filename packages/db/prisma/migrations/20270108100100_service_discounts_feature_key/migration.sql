-- H-112: configurable discounts join the Recursos catalog. Own migration: a new enum value cannot
-- be used in the transaction that adds it.
ALTER TYPE "FeatureKey" ADD VALUE 'service_discounts';
