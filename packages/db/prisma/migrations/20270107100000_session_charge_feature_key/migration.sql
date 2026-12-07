-- H-107: the session and package Pix charge joins the Recursos catalog. Own migration: a new enum
-- value cannot be used in the transaction that adds it.
ALTER TYPE "FeatureKey" ADD VALUE 'session_pix_charge';
